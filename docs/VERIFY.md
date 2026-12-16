# Verify this build

1. Open Discord and paste `discord-quest-completer.js` in the console.
2. Press **Check my setup** in the panel.
3. The screen must show your installed version, `Newer release`, `Discord account`, `Quest data`, `Panel storage`, `Ready Orbs`, `Best value`, `What is missing` and `Last error`. `Newer release` says `checking…` for a moment while the release request runs. If the request fails, it says `not checked`.
4. If `Discord account` says `not found`, open Discord while signed in and paste again.
5. If `Quest data` says `not loaded`, open the Quests page once and reopen the check. If it says `0 quests loaded`, the store is loaded and empty; that is not missing data.
6. `Newer release` is `yes` only when the latest tag is higher. `4.3.85` is newer than `4.3.84`; `4.3.85` is not newer than itself.
7. `Panel storage` must say `read and write`. If it says `blocked`, the browser blocks local storage; the goal, pauses and journal cannot be saved. Leave private mode or free some site storage, then reopen the check.
8. Press **Escape** in the setup screen. It closes and focus returns to **Check my setup**. Press Tab while it is open; focus stays on Close.
9. Check **Next up** at the top of the chart. It names one selected quest. The nearest deadline wins; with no dated quest, the highest progress wins. It shows progress, time left and Orbs. Press **Focus**; the quest list scrolls to that row and the row gets an accent rule. If no selected quest needs work, it says `All clear`.
10. Check the four status counts at the top. They are filter controls. Press **Ready**; the list shows only ready rewards and the line says `Showing ready · 1`. Press **All**; all quests return. Reload the panel and the last filter is back. Press **Focus** in **Next up** while a filter hides that quest; the filter returns to All and the row gets an accent rule.
11. Make the window 360 px wide. The panel must stay inside the window, with no horizontal scroll. The four filter controls sit in a 2x2 grid, each at least 44 px tall; the quest names wrap. The All control clears the filter.
12. Check **Deadline runway**. It lists the next four quests with `expiresAt`, oldest first. Each row shows the time left, the work left and `fits`, `late` or `manual`. The header counts those states. A completed quest is not listed. If no quest has a date, it says `No dated quest.`
13. Check the **Orbs** line under Quest mix. It shows the total and the four states, for example `Orbs 100 · 25 claimed · 10 ready · 15 running · 50 waiting`. The four numbers must add up to the total. A claimed quest counts under `claimed`, a completed or failed-claim quest under `ready`, a running quest under `running`, and every other quest under `waiting`. A reward that is not a number counts as zero.
14. Check **Orb goal** under the Orbs line. With no saved value it reads `Orb goal 1000 · 25 / 1000 · 3%`, where 25 is the claimed Orbs. Click it once; it reads 2000 and the percent halves. Keep clicking to reach 5000, 10000, `off` and 500. Reload the page and paste again; the last goal must be back. Press Tab to the control and press Enter; it changes the goal the same way.
15. The goal counts claimed Orbs only. A ready or running reward moves the total in the Orbs line, not the goal bar.

The check reads saved data and makes one read-only GitHub request. It does not start a quest.

The one step that needs your account: open the Quests page while signed in, so `Quest data` changes from `not loaded` to a count. If it stays empty, copy the `Last error` line and report it.

## What this build tested

- `npm run check`: the English gate, the build and artifact check, the unit suite, the console smoke modes, the panel layout at 320, 360, 380, 480 and 640 px, and the coverage floors.
- The state filter test: the four filter counts, the saved value, the empty view, the Focus reset and the 2x2 filter grid at 360 px.
- The focus test: the next quest, its progress and Orbs, the Focus jump and the `All clear` state. The empty and read-error states are checked too.
- The setup check test: the storage row reads `blocked` without storage and `read and write` with it, and the running release check reads `checking…`.
- The panel test renders the real `mount()`, `tally()` and `render()` against the stub DOM; the screenshots use the same HTML.
- The 360 px layout was checked in Chromium with the harness, not in the Discord client. The launcher was not run on Windows in this round. SmartScreen was not checked.
- No real Discord account, quest store, claim or rate limit was used. A changed client payload is not proven by this build.

## Ready Orbs (4.3.83)

1. Open the panel on the Quests page.
2. The filter row shows `N Orbs ready` for the quests that are ready to claim.
   The number is a word, not colour alone. A zero state says `0 Orbs ready`.
3. Press the strip. The list switches to the Ready filter and the line says
   `Showing ready · N`.
4. Press **Ready** with no ready quest. The empty view has one **Show all**
   button. Press it; the list returns to every quest.
5. Open **Check my setup**. The **Ready Orbs** row shows the same count as the
   strip and never includes a token.
6. Set the window to 320, 360, 380, 480 and 640 px. The strip and the All button
   stay on one line, and the page has no horizontal scroll.

The checks `tools/panel-filter.test.js`, `tools/doctor.test.js` and
`tools/panel-layout.test.js` cover these steps. They use the real mount(),
render() and doctorRows(), not a copy of the panel.

## Top reward (4.3.84)

1. Open the panel on the Quests page.
2. The Orbs line ends with `· top N Orbs` when at least one quest has a reward. The number is the highest single reward, not the sum.
3. Hover the line. The tooltip names the quest that owns that reward.
4. A quest with no numeric reward does not become the top reward; a zero reward hides the suffix.
5. Open **Check my setup**. The **Ready Orbs** row ends with `· top N` and uses the same number.
6. Set the window to 360 px. The Orbs line wraps inside the panel, the four filter controls stay in a 2x2 grid, and the page has no horizontal scroll.

`tools/orb-tally.test.js` checks the text and the tooltip. `tools/doctor.test.js` checks the row. `tools/panel-shot.js` saves `docs/screenshots/panel-360x800.png` and fails on horizontal scroll or an overlap between the chart, the list and the footer.


## Sort by value (4.3.85)

1. Open the panel on the Quests page. The filter row has **By progress**.
2. Press it once. It reads **By value**, and each card ends with its rate, for
   example `· 2.5 Orbs/min`. A quest that is claimed or complete has no rate.
3. Reload the page and paste again. The control is still **By value** and the
   list keeps that order.
4. Press it again. It reads **By progress**, the rates leave the cards and the
   nearest work returns to the top.
5. Open **Check my setup**. The **Best value** row shows the same rate and the
   quest name, or `none` when no selected quest still needs work.
6. Set the window to 360 px. The filter row wraps without horizontal scroll and
   the four counts stay in a 2x2 grid.
7. A quest with a count target, such as a voice activity, has no rate and no
   `s` suffix: the card reads `0 / 1 · 20 Orbs`. It sorts as no rate.

`tools/sort-value.test.js` checks the order, the rate text, the saved choice
and the doctor row against the real `mount()` and `render()`.

## Auto next (4.3.88)

1. With every quest done and claimed, press Start. The run stays on; the footer says `waiting for quests` and the log says `every quest is done · waiting for the next ones`.
2. Wait for a new quest to appear or reload the page. Within one minute the pulse adopts it, the log says `new quests arrived · driving again`, and the run drives it without a second paste.
3. Stop still ends the wait. The next Start works as before.
4. `node tools/smoke.js --waiting-next` proves the same path against the fake client.

## Claim all, hidden, ready alert and copy summary (4.3.93)

1. Open the panel with a completed, unclaimed quest visible while running. The filter row shows `claim all (1)`.
2. Press it once: it reads `confirm claim all (1)` and sends nothing. Press again: it reads `claiming…`, sends one claim request per ready quest with the sealed blob, and the log says `claimed X of N`.
3. Press `hide` on a card. It leaves the list, the queue and the time left; `hidden (1)` and `1 hidden · show` appear, and the header total stays on the full list. `hidden (1)` opens the hidden filter, `show` on the card or `1 hidden · show` brings it back, and reload keeps the set for that account.
4. Press `alert off` so it reads `alert on` with the tab title of your choice: the title becomes `(N ready) <title>`. Start arms the audio context; a new ready quest beeps once and bumps the count. Press `alert on` to go back to off: title restored, no beep.
5. Press `copy summary`. The clipboard holds five short lines: heading, ready Orbs, next deadline, state counts and top quest. The log says `Summary copied to the clipboard`.
6. `node tools/claim-all.test.js`, `node tools/hide-quest.test.js` and `node tools/alert-summary.test.js` drive the real `mount()`, `render()` and `tally()`. `npm run check` and `npm run test:panel` are green.



## Per-account preferences and pace (4.3.94)

1. Open the panel on the Quests page, press **Ready** and press **By progress** once so it reads **By value**. Click the Orb goal once so it reads 2000. Press the footer lane control once so the game limit is 2. Press `pace normal` once so it reads `pace slow`.
2. Switch the client to another Discord account and paste the script again. The filter, the sort mode, the goal, the lane limit and the pace are that account's own values: the old device-wide filter and sort are adopted once, and the other fields start at their defaults.
3. Switch back. The first account shows **Ready**, **By value**, 2000, game limit 2 and `pace slow`.
4. Press `pace slow`; it reads `pace quick` and the label names the 5 to 7 s gap. Press it again for `pace normal` and 7 to 9.5 s.
5. Pause a quest on one account, then switch accounts. The other account shows no PAUSED pill; switching back restores it.

`tools/account-prefs.test.js` and `tools/pace.test.js` drive the real `mount()`, `render()` and `tally()` against the stub DOM.

## Type filter and select all (4.3.95)

1. Open the panel. Beside the quest name box there is a `type all` button and a `select all (N)` button.
2. Press `type all`. The button reads `type video`, the list keeps only video quests, and the filter line reads `Showing all · video · 3 of 5`.
3. Keep pressing: `type game`, then `type other`, then `type all`. The list returns to every quest; the counts on the four status tiles never change.
4. Press `type video` and then the **Ready** filter. Only ready video quests stay, the line reads `Showing ready · video · 1 of 1`, and typing in the name box narrows that same list.
5. Pick a type with no matching quest. The empty view names the type and offers **Show all types**; pressing it clears only the type filter and leaves the state filter as it was.
6. Reload the panel. The saved type returns for that account; another account starts from `all`.
7. Press `select all (N)`. Every visible quest the script can drive is ticked, the button reads `clear (N)`, and the log says `selected N quests`.
8. Press it again. Those quests are unticked, the log says `cleared N quests`, and the opt-out set is saved for that account.
9. Apply a state filter or a type filter. The number in parentheses counts only the visible quests the script can drive; a view with nothing selectable hides the button.
10. Narrow the window to 320 px. The name box and both buttons wrap inside the panel with no horizontal scroll.

The checks `tools/type-filter.test.js` and `tools/select-all.test.js` cover these steps against the real mount(), render() and tally(); the screenshots in `docs/screenshots` are regenerated by `npm run test:panel`.


## Quest details and keyboard shortcuts (4.6.0)

1. Open the panel with quests loaded. Each card has a `details` control after `hide`.
2. Press `details` on a video quest. A flat line opens under the card with the task type and target, app name, Orbs reward, exact expiry time and enrolled date; the control reads `less` and its `aria-expanded` is `true`. Press `less` to close it.
3. Open a claimed quest: the detail line ends with `claimed <date>`. Open a quest with no expiry or enrollment: it says `no end date` and `not started` instead of a zero or a guess.
4. Reload or re-paste: the same quest stays open for that account; another account starts with no details open.
5. Press the footer `keys` control (or `?` with focus inside the panel): the one-row shortcut list opens; press `?` or Escape to close it.
6. With focus inside the panel: `/` puts the cursor in the name box; `a` selects every visible drivable quest and `a` again clears them; `p` pauses/resumes all selected quests; `d` cycles `density roomy`/`compact`; `t` cycles dark → light → rgb; `r` clears the state, name, type, reward, Orbs floor, auto and fit filters in one press.
7. Type `a` in the name box: no shortcut fires. Ctrl/Cmd combinations are left to the browser.

`tools/details-keys.test.js` drives the real `mount()`, `cardFor()`, `render()` and `toggleDetails()` against the stub DOM; `npm run test:panel` renders the new controls at 320 to 1440 px.

## Copy CSV and panel prefs (4.7.0)

1. In the footer press `copy csv`. The clipboard holds one header row (`name,state,percent,orbs,task,target,expires`) and one row per visible quest; hidden quests and active filters narrow the rows, and the log reads `CSV copied to the clipboard: N visible quests`.
2. Press `prefs`. The `panel prefs` dialog opens with a JSON snapshot that includes the effective defaults even before anything is saved (`dqc-sort`, `dqc-orb-goal`, `dqc-density`, `dqc-pace`, `dqc-game-limit`, `dqc-theme`, `dqc-alert` and the rest). `copy json` copies it and the log names the field count.
3. Change a setting, paste a saved snapshot into the box and press `import`. Known keys apply to the current account, unknown keys are ignored, and the log reads `Prefs imported: N fields`. Bad JSON or a wrong schema logs a short error and changes nothing.
4. `close` hides the dialog and returns `aria-expanded` to false. No network calls are made and pacing is unchanged.
