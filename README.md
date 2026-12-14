# Discord Quest Completer

Discord Quest Completer is a console script for the Discord desktop app, for people who want supported Quests finished without leaving the client open by hand.

Release [4.3.75](https://github.com/ezurinho/discord-quest-completer/releases/tag/v4.3.75) (2026-12-12) carries `discord-quest-completer.js`, `Discord-Quest-Completer-Launcher.exe` and `SHA256SUMS.txt`. The panel has a **Check my setup** screen and a quest-mix bar. Each card says how long it is until the quest ends, and the time left is the card's own share of the single video lane. Start warns when a selected video quest cannot finish before it expires. It shows the total time left for the selected quests, the clock time when they should finish, the number completed today, a seven-day summary, the current streak of days with a completed quest, the average per active day, the top weekday and a four-week chart. See [docs/VERIFY.md](docs/VERIFY.md) for the five numbers to check. Discord limits accounts aged 13 to 17 to three quests per day. The script is one file, with no browser extension and no install. The console runs one paste file, so the work code lives in short functions and [PANEL-MAP.md](docs/PANEL-MAP.md) lists the map. The launcher is optional and unsigned, so SmartScreen may warn.

At start, the launcher asks GitHub for a newer launcher. It downloads the new exe beside the current one, checks its sha256 against the digest in the release API, starts the new file and removes the old one. A failed check leaves the current launcher running. The full exe download is the only path, so there is no delta to fall back from.

## Screenshots

The panel is the real panel, rendered at both widths.

| Desktop 1440x900 | Narrow 390x844 |
|---|---|
| ![panel desktop](docs/screenshots/discord-quest-completer-1440x900.png) | ![panel narrow](docs/screenshots/discord-quest-completer-390x844.png) |

## Use it

1. Open the Discord desktop app and press `Ctrl+Shift+I` to open DevTools.
2. Open the Console tab.
3. Copy the whole of `discord-quest-completer.js`, or run `Discord-Quest-Completer-Launcher.exe`, which copies the current release to the clipboard and asks before it opens Discord.
4. Paste it into the console and press Enter.
5. Tick the quests you want and press Start. The panel sits in the corner; the QC chip brings it back after you hide it.

Chromium blocks pasting into the console the first time. Type `allow pasting` and press Enter, then paste normally. Pasting a second copy stops the first one and replaces the panel.

## Tampermonkey userscript

`discord-quest-completer.user.js` is the same panel as a userscript. It uses the session already open in the browser; there is no token to paste.

1. Install Tampermonkey in your browser.
2. Add the file: drag `discord-quest-completer.user.js` into the browser and choose **install**, or open the Tampermonkey dashboard, create a script and replace the template with the whole file. If the browser shows the file as text, paste it into a new dashboard script and save.
3. Open `https://discord.com/app` and wait for the page to load. The panel is in the top-right corner, clear of the guild list and the message box.
4. Tick the quests you want and press **start**. **hide** leaves a small `qc` chip; the header drags the panel; a resize keeps it inside the window.

The script matches `https://discord.com/app`, `https://discord.com/app/*` and `https://discord.com/channels/*` only. It runs in page context (`@grant none`) so it can read the client's quest store and use the same request path as the client. Update it by installing the new file over the old one; Tampermonkey keeps one copy.

## Launcher options

`Discord-Quest-Completer-Launcher.exe --help` prints the options. `--no-open` writes the script without a dialog, clipboard copy or Discord window. `--status-file <path>` writes a JSON report with the launcher version and result.

## Run from source

```bash
npm ci
npm run build
npm run check
```

`npm run build` writes `discord-quest-completer.js`. `npm run check` runs the English gate, the build check and the console smoke tests.

## Real client payload check

The contract test uses a hand-built payload. A payload copied from the Discord client is not in this repo, so a changed client build is not proven.

To capture one:

1. Open the Discord desktop app and press `Ctrl+Shift+I`.
2. Open the Quests page once, so the client loads its store.
3. Paste the whole of `tools/capture-quest-store.js` into the Console and press Enter. The script copies JSON to the clipboard.
4. Save the clipboard as `tests/fixtures/quest-store.real.json`. Do not commit this file; it holds account progress.
5. Run `npm run test:real -- tests/fixtures/quest-store.real.json`.

The check reads the captured file with the same `allQuests` function the console script uses. It fails if a quest is missing `id`, `config`, `userStatus` or tasks, and it prints the active quest count.

## What it does not do

- It does not automate stream, achievement, Xbox or PlayStation quests. Those are labelled and left alone.
- It does not bypass Discord's rate limits or enrolment blocks, and it does not claim rewards that the client has not marked complete.
- It does not install an extension or change the Discord client. It runs only in the DevTools console you open.
- It does not guarantee that a quest endpoint will keep working; Discord can change it.

Automating quests can break Discord's terms. Use an account you are willing to lose.

Releases before round 47 were published by GitHub Actions. From round 47, ezurinho publishes each release.
