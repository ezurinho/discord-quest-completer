# Discord Quest Completer

A console script and userscript that finishes supported Discord Quests for you. It uses the session already open in the app, so there is no token.

Release [4.39.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.39.0) (2026-12-23): **claimed history sync and API suspension**. At Start and on a quest re-read, the panel reads `GET /quests/@me/claimed` and adds any claimed quest missing from the local history with its real claimed time and Orbs. `GET /quests/@me` can return `quest_access_suspended_until`, `is_quest_access_suspended` and `excluded_quests`: the panel reads them, stops a suspended account at Start and mid-run, and the setup check shows an `Excluded quests` row. Details show `starts <date>` for a quest that has not started yet, and the `SOON` pill names the start date. A second quest on a live stand-in logs `same game: <name> · N quests on one stand-in`. The daily cap line says `cap 3 (13-17)`. Tests: `tools/round438.test.js`. Release [4.38.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.38.0) (2026-12-23): **real game data and reward codes**. Before a game stand-in starts, the panel reads the public application list (`GET /applications/public?application_ids=<id>`) and uses the real game name, icon, exe name, exe path and command line. The exe picker skips test builds and launchers, prefers a bare exe and does not double a rooted folder. A claimed reward-code quest gets a `code` chip on the card: a click reads `GET /quests/<id>/reward-code`, shows `code <value>` in details and copies it to the clipboard. The enroll body reads `traffic_metadata_sealed` as well as `trafficMetadataSealed` and falls back to the quest store. The panel reads `quest_enrollment_blocked_until` from `GET /quests/@me` and shows the later block date in the setup check. Two quests on the same game share one stand-in and one lane slot, and the lane shows `Game 1/1 · 2 quests`. Tests: `tools/round437.test.js`. Release [4.37.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.37.0) (2026-12-22): **reward truth and paced joins**. Cards and details show the Nitro bonus Orbs (`200 Orbs · 240 with Nitro`), non-Orb rewards (`collectible: Goose Thug`, reward codes, in-game items, Nitro trials) and the claim window (`claim by <date>`). Claim history uses the claimed Orb amount Discord reports. Tiered quests show the top tier. `PLAY_ON_MOBILE` is a manual mobile quest, stream quests say `Needs Go Live with a friend`, console quests name Xbox or PlayStation, achievements name the activity, the game or the app, and an unknown key with an event is credited by the app instead of faked as a desktop game. Details show the task title, description and a link note. Joins and auto-claims go out one at a time with a random 2.5 to 6.5 second gap, and the quest that ends first is joined first. `claim all` waits the same gap. The setup check shows the enrolment block and quest access state. Tests: `tools/round436.test.js`. Release [4.36.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.36.0) (2026-12-22): **panel look pass**. The Quest Log skin is cleaner: rounded cards with a state rail and soft tint, round status pills, a 6 px progress bar, a drawn checkbox, a tighter header with play and stop marks, colour edges on the state tiles, a search mark in the name box, a ring on Focus, and loading and error dots in the footer. No logic changed. The module scan now skips Discord's i18n message proxy, which answers every property with a function, so the panel finds the real REST client and quest store again and quests read on the current Discord build. If Discord suspends quest access while a run is live, the panel stops at once and logs the date. A finished game quest keeps its stand-in process for a random 48 to 120 seconds before it is released. The game lane reads Discord's own `isProgressingOnDesktop` flag and shows `1/1 accepted` or `0/1 accepted`; `Info` prints it too. Tests: `tools/round435.test.js`. Release [4.34.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.34.0) (2026-12-22): **real voice stream key, safer module detection and paste budget room**. The activity heartbeat now uses the voice channel the user is in (guild or DM call) before it falls back to the first DM. The REST client is found by its real shape (`get`, `post`, `put`, `patch`, `del`), so a `get`/`post` decoy is ignored. Quest ids with quotes, slashes or spaces never enter the list, the prefs snapshot carries no account id, and the paste build keeps free lines under the 1,300-line wall. Tests: `tools/round434.test.js`. Release [4.33.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.33.0) (2026-12-22): **Orb balance, desktop notifications and claim history**. The footer shows the Orb balance on the account from Discord's `VirtualCurrencyStore` or one read-only `GET /users/@me/virtual-currency/balance`, and a click reads it again. `notify on` shows a desktop notification when a new quest is ready to claim, when a quest ends inside 24 hours and when every quest is done. `history` opens the local claim history with `copy history` and `clear history`; the name filter also matches the app name. Release [4.32.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.32.0) (2026-12-22): **auto-update on GitHub releases**. The panel checks the latest release, shows `update vX.Y.Z`, downloads the release file, checks its SHA-256 digest from the GitHub release API and checks that the script version matches the tag before it copies the verified script to the clipboard. The userscript has `@updateURL` and `@downloadURL`, so Tampermonkey updates it by itself. The launcher checks the `sha256:` digest, caps the download size, swaps the exe and rolls back if the new exe fails to start. Tests: `tools/round432.test.js` and `launcher/update_test.go`. Release [4.31.0](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.31.0) is **the Quest Log skin**: new dark, light and rgb colours, a serif title, a fixed header and footer, and one scroll area for the chart, queue, quest list and log. Release [4.30.4](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.30.4) reads the Discord Orbs Quest Home snake_case payloads and new DOM cards. Release [4.30.3](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.30.3) adds **orbs open** to the footer. Release 4.29.0 adds a **claim streak** to the footer. Release 4.28.0 keeps the update notice current and the download fail-closed. Release 4.27.0 adds **orbs today**. Release 4.26.0 adds **copy debug** to the footer. The release carries `discord-quest-completer.js`, `discord-quest-completer.user.js`, `Discord-Quest-Completer-Launcher.exe` and `SHA256SUMS.txt`.

[![Download the latest release](https://img.shields.io/badge/Download-v4.39.0-2ea44f?style=for-the-badge&logo=github)](https://github.com/ezurinho/discord-quest-completer/releases/latest)

The panel map is in [docs/PANEL-MAP.md](docs/PANEL-MAP.md): every control, its source line and its line in the built file.

## Install

1. Open the Discord app and press `Ctrl+Shift+I`.
2. Open the Console tab. Type `allow pasting` once if Chromium blocks the paste.
3. Copy all of `discord-quest-completer.js`, paste it and press Enter.
4. Or run `Discord-Quest-Completer-Launcher.exe`: it copies the current release and asks before it opens Discord.

The launcher is optional and unsigned, so SmartScreen may warn. `--no-open` writes the script without a dialog, and `--status-file <path>` writes a JSON report. `--help` lists both. On start, the launcher checks the latest GitHub release, downloads the new exe, checks its SHA-256 digest from the release API, swaps the file and starts the new build. If the new exe fails to start, the old exe comes back.

## Updates

- **Launcher**: checks the latest GitHub release on start, downloads `Discord-Quest-Completer-Launcher.exe`, checks the `sha256:` digest from the release API, swaps the exe and restarts. A missing digest, a bad digest or a failed start keeps the old exe.
- **Userscript**: the metadata has `@updateURL` and `@downloadURL` pointing at `releases/latest/download/discord-quest-completer.user.js`. Tampermonkey checks the release asset and updates the script by itself when `@version` is higher.
- **Panel**: checks the latest GitHub release once and again on focus after five minutes. When a newer tag exists, the header shows `update vX.Y.Z`. `download & verify` downloads the release file (the tag mirror or the release asset), checks its SHA-256 digest from the release API, checks that the script version matches the tag, and copies the verified script to the clipboard. The panel never runs downloaded code.
- **Release**: every update is a GitHub tag and release with `discord-quest-completer.js`, `discord-quest-completer.user.js`, `Discord-Quest-Completer-Launcher.exe` and `SHA256SUMS.txt`.

## Use

1. Tick the quests you want and press Start.
2. The panel sits in the corner. Hide leaves a `qc` chip; the chip brings it back.
3. Pasting a second copy stops the first one and replaces the panel.

## Tampermonkey

`discord-quest-completer.user.js` is the same panel as a userscript. Install Tampermonkey, drag the file into the browser and confirm. It starts on `https://discord.com/quest-home` and needs no token. Tampermonkey checks `@updateURL` and updates the script by itself from the latest release asset.

## Features

- Rewards: cards and details show the base Orbs and the Nitro amount when Discord sends both (`200 Orbs · 240 with Nitro`). Quests without Orbs name their reward instead (`collectible: Goose Thug`, `reward code: ...`, `in-game item: ...`, `Nitro trial: ...`). Details show `claim by <date>` from `rewards_expire_at`, and the claim history uses the claimed Orb amount Discord reports.
- Real game data: before a game stand-in starts, the panel reads `GET /applications/public?application_ids=<id>` and uses the real game name, icon, exe name, exe path and command line. The exe picker skips test builds and launchers, prefers a bare exe and does not double a rooted folder. With no client API or a failed read, the name-based fallback stays.
- Claimed history sync: at Start and on a quest re-read, the panel reads `GET /quests/@me/claimed` and adds any claimed quest missing from the local history with its real claimed time and Orbs. History, today Orbs, streak and the session summary now include quests claimed in the app or on another device.
- API suspension and excluded quests: `GET /quests/@me` can return `quest_access_suspended_until`, `is_quest_access_suspended` and `excluded_quests`. The panel reads them, stops a suspended account at Start and mid-run (the later of the store and API dates wins), and the setup check shows an `Excluded quests` row. `Info` logs the excluded count.
- Start date: details show `starts <date>` for a quest that has not started yet, and the `SOON` pill names the start date.
- Shared game log: when a second quest joins a live stand-in, the log says `same game: <name> · N quests on one stand-in`.
- Daily cap wording: the footer line says `cap 3 (13-17)` because Discord's three-a-day cap applies to ages 13 to 17.
- Reward codes: a claimed reward-code quest gets a `code` chip on its card. A click reads `GET /quests/<id>/reward-code`, shows `code <value>` in details and copies the code to the clipboard. A second click copies it again with no new request.
- Shared game stand-in: two quests on the same game share one stand-in and one lane slot, and the lane shows `Game 1/1 · 2 quests`. The stand-in stays while any quest still wants it and is removed once when the last one leaves.
- Enrolment block: the panel reads `quest_enrollment_blocked_until` from `GET /quests/@me` too and shows the later block date in the setup check. The enroll body reads `traffic_metadata_sealed` as well as `trafficMetadataSealed` and falls back to the quest store.
- Task names: `PLAY_ON_MOBILE` is a manual mobile quest (`Needs the mobile app`), stream quests say `Needs Go Live with a friend`, console quests name Xbox or PlayStation, achievements name the activity, the game or the app, and an unknown key with an event is credited by the app. Details show the task title, description and a link note when Discord sends `account_link_instructions`.
- Paced joins and claims: joins and auto-claims go out one at a time with a random 2.5 to 6.5 second gap, and the quest that ends first is joined first. `claim all` waits the same gap between claims. Stop clears the queue; a manual single claim stays immediate.
- Setup check: shows the enrolment block date (from the quest store or the API) and the quest access state beside the other rows.
- Suspension stop: if Discord suspends quest access while a run is live, the next pulse, video tick, activity beat or game pump stops the run and logs the date. The footer also shows `QUEST ACCESS SUSPENDED`. Before, only Start checked it.
- Game session tail: a finished game quest keeps its stand-in process for a random 48 to 120 seconds before it is released, because real play overshoots. Stop releases it at once; a quest paused, hidden or unticked before it finishes gets no tail.
- Accepted flag: when the client has `QuestStore.isProgressingOnDesktop`, the game lane shows `1/1 accepted` or `0/1 accepted` and `Info` prints `diagnose: game <id> accepted: yes` or `no`. Older builds without the method show no count.
- Game lane log: `game started: <name>`, `done · keeping the game open for Ns` and `game closed`.
- Activity heartbeat: the stream key follows the voice channel you are in right now. A guild voice channel uses `guild:<guild>:<channel>:<user>`, a DM call uses `call:<channel>:<user>`, and with no call it falls back to the first DM and then the first guild voice channel.
- Orb balance: the footer shows `balance N orbs` from Discord's `VirtualCurrencyStore` or one read-only `GET /users/@me/virtual-currency/balance`. It reads `balance —` when the number is not known, and a click reads it again. The panel never spends or redeems Orbs.
- Desktop notifications: `notify off` in the footer tools turns into `notify on` after the browser grants permission. One system notification shows for a new ready quest, for a quest that ends inside 24 hours and when every quest is done. A missing or blocked permission stays silent and logs why.
- Claim history: `history` in the footer tools opens the local claim history for this account, newest first. `copy history` copies plain text and `clear history` needs a second click within five seconds.
- Name filter: the box matches the app name too, so `fortnite` finds a quest called "Play a game on your desktop".
- Session summary: when a run stops, the activity log gets one line such as `session · 2 claimed · 15 Orbs · 4m` (or `session · nothing claimed · 1 failed · 2m`); `copy summary` adds it as `last session`. Claimed quests and Orbs come from the local claim history, failed claims from the journal, and the run is timed from Start to Stop; a run that finished nothing logs no line.
- Status filters: Claimed, Ready, Running and Waiting, with All and a saved choice per device.
- Pin a quest with `pin` on its card: it sorts to the top of every sort mode, turns `unpin`, and the `pinned (N)` chip filters to pinned quests. Pinned ids are saved per account under `dqc-pinned`; hiding a pinned quest still keeps it out of the list.
- **By progress**, **By value**, **By deadline**, **By orbs**, **By shortest** or **By name**: value orders the list by Orbs per minute; deadline puts the nearest expiry first, then quests without one; orbs puts the richest reward first; shortest puts the fewest seconds of work left first and count targets after the timed work; name orders ready and active quests alphabetically, ignoring case; finished quests stay last in every mode and a pinned quest stays on top. The choice is saved per account.
- Name filter box: a lowercase search field narrows the visible cards, works with the state filters, and shows `Showing all · 2 of 5`; an empty result offers `Clear filter`. State counts stay on the full list.
- `type all` beside the name box cycles `all`, `video`, `game` and `other` to narrow the list by quest type; it stacks with the state filter and the name box (`Showing all · video · 3 of 5`), an empty view offers `Show all types`, and the choice is saved per account.
- `reward all` beside the type button cycles `all`, `orbs` and `other` (quests without Orbs); it stacks with the state filter, the type filter and the name box (`Showing all · video · orbs · 2 of 5`), an empty view offers `Show all rewards`, and the choice is saved per account.
- `auto off` beside `min` toggles the quests this script cannot drive out of the list (achievement, console, not-yet-started, voice activity without a key) while claimed quests stay as history; it names itself in the `Showing` line (`Showing all · auto · 4 of 8`) and saves per account under `dqc-auto`.
- `fit off` toggles dated quests whose remaining work outruns the time left before they expire out of the list; undated quests and the history stay, and an empty view names the filter and clears both with `Show every quest` (per account, saved under `dqc-fit`).
- `hide done` beside the other list pruners hides claimed quests from the list, the plan and the CSV while every count stays on the full list; the button turns `show done`, the choice is saved per account under `dqc-hide-done`, an empty view offers `Show done`, `r` clears it and the prefs snapshot carries it.
- `min 0` beside the reward button cycles the Orbs floor `0`, `50`, `100`, `250`, `500` and `1000` and hides every quest that pays less; it stacks with the state, type, reward and name filters (`Showing all · min 100 · 2 of 4`), an empty view offers `Show all Orbs`, `select all` follows the visible quests, and the choice is saved per account under `dqc-min-orbs`.
- `select all (N)` ticks every visible quest the script can drive, and reads `clear (N)` to untick them; cleared quests are saved as opt-outs per account and the count follows the current filter, so only what is on screen changes.
- **Next up** card with the nearest deadline and one **Focus** jump.
- **Check my setup** with a **Best value** row.
- Quest mix, Orbs by state, an Orb goal and a **Deadline runway**.
- Header countdown to the next deadline (`next deadline 2h 14m`); when two or more quests end within ten minutes of the soonest it adds ` · N due`. It turns amber under one hour and refreshes on its own.
- Daily count, seven-day summary, streak and a four-week chart.
- Simple and Advanced: Simple is the default and shows only the basics: Start, Stop, theme, the mode toggle, Hide, the quest cards and a short footer (count, next deadline, closing soon, pending/claimed, ready to claim). Advanced adds the chart, queue, log, Copy, Info, the extra stats and the tool row. The header toggle names the next mode and the choice is saved per device under `dqc-mode`.
- Quest Log skin at 360 px: deep ink, teal accent, gold Orbs, a serif title, rounded cards with a state rail and round status pills. No gradients. One soft panel shadow.
- The header and footer stay fixed. The chart, queue, quest list and log scroll together in the middle.
- Footer stats sit in two columns. In Advanced, the tool buttons sit in one row that scrolls sideways.
- Status colours: teal for running, gold for ready, green for claimed, red for errors. The running pill and the Start button pulse while a run is live; reduce motion stops the pulse.
- The `qc` chip after Hide uses the same dark, light and rgb colours as the panel.
- Theme button: dark first, then light, then rgb. The rgb skin animates one hue across title, accent and frame; reduce motion freezes it. The choice is saved per device.
- Update button opens a short changelog popover (up to three lines) with a link to the release and `download & verify`, which checks the release asset digest and the script version, then copies the verified script to the clipboard.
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

## Safety

Discord has been enforcing against quest automation since 2026. Reports include 10 to 15 day quest access suspensions and an account standing violation. The panel stops when Discord marks the account as suspended, keeps a finished game open for a short random tail, and never fakes an executable fingerprint. It cannot hide automation. Use an account you are willing to lose.

## What it does not do

- It does not forge an executable fingerprint or run an OAuth grant to fake an achievement in an activity.
- It does not read or press the Orbs Shop, spend Orbs or buy Nitro credits. It only reads the Orb balance.
- It does not accept or claim a quest that Discord has not marked available or completed.
- It does not automate stream, achievement, Xbox or PlayStation quests.
- It does not bypass rate limits, enrolment blocks or incomplete rewards.
- It can stop working when Discord changes a quest endpoint.

Automating quests can break Discord's terms. Use an account you are willing to lose.
