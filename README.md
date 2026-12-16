# Discord Quest Completer

A console script and userscript that finishes supported Discord Quests for you. It uses the session already open in the app, so there is no token.

Release [4.8.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.8.0) adds a footer `budget` control that cycles `off`, `15m`, `30m`, `1h`, `2h` and `4h` and saves the choice per account under `dqc-budget`. While a budget is active, the Time budget card plans the visible supported quests nearest deadline first, shows how many fit, run over the budget or miss their deadline, and paints the fit/over split; the value is included in the `prefs` snapshot. No new network calls and no change to pacing: ToS risk is unchanged. Release [4.7.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.7.0) adds a footer `copy csv` control that copies the visible quests as CSV with the active filters applied, and a `prefs` dialog that copies a JSON snapshot of the panel settings (effective defaults included) and imports one back for the current account; no new network calls, no change to pacing and ToS risk is unchanged. Release [4.6.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.6.0) adds a per-card `details` button that opens a flat detail line with the requirement, application, Orbs reward, exact expiry and enrolled/claimed dates from the client quest data (open ids saved per account under `dqc-expanded`, missing data named honestly), and keyboard shortcuts inside the panel: `/` search, `a` select all visible, `p` pause all, `r` clear filters, `d` density, `t` theme, `?` or Escape for the shortcuts help shown by the footer `keys` control. No new network calls and no change to pacing: ToS risk is unchanged. Release [4.5.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.5.0) adds an `auto` toggle that hides every quest the script cannot drive (achievement, console, not-yet-started and voice activity without a key, with claimed quests kept as history) and a `fit` toggle that hides dated quests whose remaining work outruns the time left before they expire; both stack with every other filter, show in the `Showing` line, narrow `select all` and `copy plan`, save per account under `dqc-auto` and `dqc-fit`, and an empty view offers one `Show every quest` action that clears both. No new network calls and no change to pacing: ToS risk is unchanged. Release [4.4.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.4.0) adds a footer `copy plan` control that copies only the visible quests as a plain checklist (state, percent, Orbs, deadline) with the active filters applied, and a per-account `density` control (`roomy` / `compact`) that hides the activity log and More stats block and tightens card padding. No new network calls and no change to pacing: ToS risk is unchanged. Release [4.3.99](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.99) adds a sixth sort mode, **By name** (ready and active work first, case-insensitive by quest name, finished quests last, pinned above every mode), and an **Orbs floor**: a `min` button beside `reward` cycles `0`, `50`, `100`, `250`, `500` and `1000` Orbs and hides every quest that pays less, stacks with the state, type, reward and name filters, names the floor in the `Showing` line and saves per account under `dqc-min-orbs`. No new network calls and no change to pacing: ToS risk is unchanged. Release [4.3.98](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.98) adds pinned quests: `pin` on a card keeps that quest at the top of every sort mode, turns `unpin`, and a `pinned (N)` chip filters the list to pinned quests. Pinned ids are saved per account under `dqc-pinned`; hiding a pinned quest still keeps it out of the list. No new network calls and no change to pacing: ToS risk is unchanged. Release [4.3.97](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.97) adds a `reward` filter beside the type button that cycles `all`, `orbs` and `other` so quests without Orbs leave the list, and a fifth sort mode, **By shortest**, that puts the quest with the fewest seconds of work left first and count targets after the timed work. Release [4.3.96](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.96) adds a fourth sort mode, **By orbs**: ready and active quests first, richest Orbs reward first, finished quests last, saved per account (`dqc-sort`), and the sort button now cycles progress → value → deadline → orbs. Release [4.3.95](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.95) adds a `type` filter beside the quest name box that cycles `all`, `video`, `game` and `other`, and a `select all (N)` control that ticks every visible quest the script can drive and clears them on a second press; both follow the account and the current filters. Release [4.3.94](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.94) makes the panel preferences per account (filter, sort, Orb goal, game lane limit and video pace) and adds a footer `pace` control that cycles `normal`, `slow` and `quick` for the video tick gap, while a saved pause now follows the account on a switch. Release [4.3.93](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.93) adds a `claim all (N)` bar with an inline confirm, per-account hidden quests with a `hidden (N)` filter and `N hidden · show` reset, a saved ready alert (short beep and `(N ready)` in the tab title), a `copy summary` button, and lowercase labels in the filter, doctor and queue rows. Release [4.3.92](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.92) adds a lowercase quest name filter box that works with the state filters and a third sort mode, **By deadline** (nearest expiry first, no deadline last). Release [4.3.91](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.91) adds a live countdown to the next check while the run waits for new quests (`waiting for quests · next check 0:42`), and the deadline chip now names the exact local end time in its tooltip and aria label. Release [4.3.90](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.90) adds an animated RGB skin, an update button that opens a short changelog popover, and `save report` for completed quests. Release [4.3.89](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.89) names how many quests end together in the header countdown (`next deadline 20m · 2 due`). Release [4.3.88](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.88) adds **auto next**: with every quest done the run stays armed, the footer says `waiting for quests`, and the next quest is driven without a second paste. It also widens the panel type and spacing, and keeps the frames at `docs/renders`. Release [4.3.87](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.87) carries `discord-quest-completer.js`, `discord-quest-completer.user.js`, `Discord-Quest-Completer-Launcher.exe` and `SHA256SUMS.txt`.

The panel map is in [docs/PANEL-MAP.md](docs/PANEL-MAP.md): every control, its source line and its line in the built file.

## Install

1. Open the Discord app and press `Ctrl+Shift+I`.
2. Open the Console tab. Type `allow pasting` once if Chromium blocks the paste.
3. Copy all of `discord-quest-completer.js`, paste it and press Enter.
4. Or run `Discord-Quest-Completer-Launcher.exe`: it copies the current release and asks before it opens Discord.

The launcher is optional and unsigned, so SmartScreen may warn. `--no-open` writes the script without a dialog, and `--status-file <path>` writes a JSON report. `--help` lists both.

## Use

1. Tick the quests you want and press Start.
2. The panel sits in the corner. Hide leaves a `qc` chip; the chip brings it back.
3. Pasting a second copy stops the first one and replaces the panel.

## Tampermonkey

`discord-quest-completer.user.js` is the same panel as a userscript. Install Tampermonkey, drag the file into the browser and confirm. It starts on `https://discord.com/quest-home` and needs no token.

## Features

- Status filters: Claimed, Ready, Running and Waiting, with All and a saved choice per device.
- Pin a quest with `pin` on its card: it sorts to the top of every sort mode, turns `unpin`, and the `pinned (N)` chip filters to pinned quests. Pinned ids are saved per account under `dqc-pinned`; hiding a pinned quest still keeps it out of the list.
- **By progress**, **By value**, **By deadline**, **By orbs**, **By shortest** or **By name**: value orders the list by Orbs per minute; deadline puts the nearest expiry first, then quests without one; orbs puts the richest reward first; shortest puts the fewest seconds of work left first and count targets after the timed work; name orders ready and active quests alphabetically, ignoring case; finished quests stay last in every mode and a pinned quest stays on top. The choice is saved per account.
- Name filter box: a lowercase search field narrows the visible cards, works with the state filters, and shows `Showing all · 2 of 5`; an empty result offers `Clear filter`. State counts stay on the full list.
- `type all` beside the name box cycles `all`, `video`, `game` and `other` to narrow the list by quest type; it stacks with the state filter and the name box (`Showing all · video · 3 of 5`), an empty view offers `Show all types`, and the choice is saved per account.
- `reward all` beside the type button cycles `all`, `orbs` and `other` (quests without Orbs); it stacks with the state filter, the type filter and the name box (`Showing all · video · orbs · 2 of 5`), an empty view offers `Show all rewards`, and the choice is saved per account.
- `auto off` beside `min` toggles the quests this script cannot drive out of the list (achievement, console, not-yet-started, voice activity without a key) while claimed quests stay as history; it names itself in the `Showing` line (`Showing all · auto · 4 of 8`) and saves per account under `dqc-auto`.
- `fit off` toggles dated quests whose remaining work outruns the time left before they expire out of the list; undated quests and the history stay, and an empty view names the filter and clears both with `Show every quest` (per account, saved under `dqc-fit`).
- `min 0` beside the reward button cycles the Orbs floor `0`, `50`, `100`, `250`, `500` and `1000` and hides every quest that pays less; it stacks with the state, type, reward and name filters (`Showing all · min 100 · 2 of 4`), an empty view offers `Show all Orbs`, `select all` follows the visible quests, and the choice is saved per account under `dqc-min-orbs`.
- `select all (N)` ticks every visible quest the script can drive, and reads `clear (N)` to untick them; cleared quests are saved as opt-outs per account and the count follows the current filter, so only what is on screen changes.
- **Next up** card with the nearest deadline and one **Focus** jump.
- **Check my setup** with a **Best value** row.
- Quest mix, Orbs by state, an Orb goal and a **Deadline runway**.
- Header countdown to the next deadline (`next deadline 2h 14m`); when two or more quests end within ten minutes of the soonest it adds ` · N due`. It turns amber under one hour and refreshes on its own.
- Daily count, seven-day summary, streak and a four-week chart.
- Flat skin at 360 px: one accent colour, solid lines, no gradient and no shadow.
- Theme button: dark first, then light, then rgb. The rgb skin animates one hue across title, accent and frame; reduce motion freezes it. The choice is saved per device.
- Update button opens a short changelog popover (up to three lines) with a link to the release.
- `save report` writes a text file of completed quests to Downloads; Copy still copies the journal.
- `claim all (N)` beside the ready Orbs strip arms on the first click, claims every ready unclaimed visible quest on the second, and logs `claimed X of N`.
- Hide a quest from its card: it leaves the list, the queue and the time left, while the counts stay on the full list. The `hidden (N)` chip filters hidden quests and `N hidden · show` brings them back; the set is saved per account.
- Ready alert toggle in the footer: beeps once for a new ready quest and shows `(N ready)` in the tab title; the first Start click creates the audio context. It is silent when audio is unavailable.
- `copy summary` copies ready Orbs, next deadline, state counts and the top quest as short plain text.
- `copy plan` copies only the visible quests as a plain checklist (`[ ]`, `[*]` ready, `[x]` claimed, name, state, percent, Orbs, deadline); all active filters shape it, the header names visible/hidden counts, and click or Enter/Space copies it.
- `details` on a card opens a flat detail line under it: task type and target, application name, Orbs reward, exact expiry time and enrolled/claimed dates; the button turns `less`, and open ids are saved per account under `dqc-expanded`. Missing values read `no task config`, `no end date` or `not started`.
- Keyboard shortcuts inside the panel: `/` focuses the name box, `a` selects or clears every visible drivable quest, `p` pauses or resumes all, `r` clears all narrowing filters, `d` cycles density, `t` cycles dark → light → rgb, and `?` or Escape opens/closes the footer `keys` help. Typing in a field and Ctrl/Cmd combinations are left alone.
- `density roomy` / `density compact` (per account, saved under `dqc-density`): compact hides the activity log and More stats block and tightens card padding; the control updates its aria-pressed and label and responds to Enter/Space.
- Auto next keeps the run armed when every quest is done; the footer counts down to the next check (`waiting for quests · next check 0:42`) and refreshes every second until a new quest arrives.
- The deadline chip names the exact local end time in its tooltip and screen reader label (`ends Mon 14:30`).
- Per-account panel preferences (state filter, type filter, reward filter, Orbs floor, auto/fit, sort mode, Orb goal, game lane limit, video pace, density and expanded quest details) are saved under each Discord account, and the old device-wide value is adopted once.
- `pace normal` in the footer cycles `normal` (7 to 9.5 s), `slow` (11 to 15 s) and `quick` (5 to 7 s) for the gap between video ticks, with the gap named in the tooltip and screen reader label.
- Pause state follows the account: a switch reloads that account's pauses, hidden quests and journal, so no other account's pause pill stays on a card.
- `budget off` in the footer cycles `off`, `15m`, `30m`, `1h`, `2h` and `4h` for a session time budget, saved per account under `dqc-budget` and included in `prefs`. While active, the **Time budget** card plans the visible supported quests by nearest deadline, then shortest work, and reports `fit`, `over` and `late` counts plus the fit/over bar; untimed activities are named instead of guessed, and a saved invalid value falls back to off.

## Run from source

```bash
npm ci
npm run build
npm run check
```

`npm run build` writes `discord-quest-completer.js`. `npm run check` runs the English gate, the build check and the smoke tests.

## What it does not do

- It does not automate stream, achievement, Xbox or PlayStation quests.
- It does not bypass rate limits, enrolment blocks or incomplete rewards.
- It can stop working when Discord changes a quest endpoint.

Automating quests can break Discord's terms. Use an account you are willing to lose.
