# Panel UI

The panel is a small quest log that sits over Discord. It is 360 px wide and
opens at the top right. The header and footer stay in place. The middle is
`#dqc-scroll`: it scrolls as one column with the chart, queue, quest list and
log.

## Look

The skin is called Quest Log. It uses deep ink surfaces, a teal accent, gold
for Orbs and ready rewards, green for claimed quests and red for errors. The
title is Georgia serif. The rest is the system sans font with tabular numbers.
The log and the version chip use a monospace font.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `--bg` | `#0f141b` | `#f3f5f8` | panel and chart base |
| `--raise` | `#151c26` | `#ffffff` | header and footer |
| `--card` | `#18212d` | `#ffffff` | cards, chips, tiles |
| `--line` | `#2a3647` | `#d3dbe5` | borders and rules |
| `--ink` | `#edf2f8` | `#17212d` | main text |
| `--mut` | `#a7b4c6` | `#4b5a6d` | meta text |
| `--dim` | `#7e8da2` | `#5c6c80` | quiet labels |
| `--acc` | `#5ad1c0` | `#0f766e` | start, running, focus |
| `--gold` | `#f0bd63` | `#946200` | Orbs, ready, claim |
| `--green` | `#7fe0a6` | `#1c7a4c` | claimed, done |
| `--red` | `#ff9d9d` | `#b42318` | stop, errors |

The rgb theme keeps the dark base and moves one hue across the accent, the
frame and the title. Reduce motion freezes the hue at 95.

## Type

- Title: Georgia 16.5 px, weight 600.
- Quest name: system sans 13 px, weight 600.
- Meta and stats: system sans 11 px.
- Buttons and chips: system sans 10 to 10.5 px, weight 600.
- Log and version: monospace 9.5 to 11 px.

Buttons, chips and labels are lowercase. Numbers use tabular figures so counts
do not jump.

## Layout

- Header: logo mark, title, version chip, deadline chip and one row of seven
  buttons. Start is the filled accent button. Stop turns red when a run is
  live. Copy, Info and Hide are quiet buttons. Light and Advanced are toggle
  chips.
- Cards: a 3 px left rail marks the state. The icon tile and the status pill
  use the same colour. The progress bar is 4 px tall with round ends. Pin, hide
  and details are small chips under the meta line.
- Chart (Advanced): the Next up card sits on top. The four state tiles are
  filters. The filter row, name box and More stats block follow.
- Footer: the count line spans the full width. The next deadline and closing
  soon lines span the full width. The other stats sit in two columns,
  including the Orb balance. In Advanced, the tool buttons sit in
  `#dqc-tools`, one row that scrolls sideways.
- Dialogs: Check my setup, panel prefs and claim history cover the panel with
  a full-height sheet. The close button is easy to hit.
- History rows: each row is a card with the quest name and a mono line for
  the local date, time and Orbs. The clear button turns red after the first
  click and waits for the second.

## States and feedback

- Running: the Start button is disabled and shows a pulsing dot. The Stop
  button turns red. The live card gets a teal rail, a teal tint and a pulsing
  pill dot.
- Ready to claim: gold rail, gold icon, gold pill and gold progress bar.
- Claimed: green rail, green icon, green pill and green progress bar.
- Claim all: the first click arms the button in gold and reads
  `confirm claim all (N)`. The second click claims.
- Errors: the split line turns red and stays clickable to read quests again.
- The footer highlights a closing-soon line, ready Orbs and today Orbs only
  when they have a value.
- The notify toggle turns gold when desktop notifications are on. The balance
  reads `balance —` until a number is known.
- The `qc` chip after Hide uses the panel theme tokens in dark, light and rgb.

## Accessibility

- Every control has a visible focus ring in the accent colour.
- Header buttons have `aria-label` text. Theme and mode labels follow the next
  choice.
- The panel sets `color-scheme` for dark and light, so scrollbars and inputs
  match the theme.
- Text contrast is at least 4.5:1 in both themes. The old light-theme Stop
  button was 1.26:1 and is fixed.
- Reduce motion turns off every animation and transition.
- The log, dialogs and scroll area use `overscroll-behavior: contain`.

## Tests and renders

- `tools/panel-theme.test.js`, `tools/panel-layout.test.js`,
  `tools/panel-style.test.js`, `tools/panel-filter.test.js`,
  `tools/panel-report.test.js`, `tools/mode-update.test.js`,
  `tools/density.test.js`, `tools/details-keys.test.js`, `tools/ui-pass.test.js`
  and the round tests cover the panel DOM, CSS and behavior.
- `tools/panel-layout.test.js`, `tools/panel-shot.js`,
  `tools/panel-rgb-check.js`, `tools/panel-renders.js` and
  `tools/userscript-layout.test.js` run in Chromium when Playwright is
  installed.
- `docs/renders/` holds the dark, light, rgb and budget renders.
  `docs/screenshots/` holds the README shots at 360, 390, 640 and 1440 px.

## Sources

- Discord design tokens and type scale: `https://www.designmd.co/d/discord`
- Vercel Web Interface Guidelines:
  `https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md`
- Dashboard hierarchy and density notes:
  `https://www.uxpin.com/studio/blog/dashboard-design-principles/` and
  `https://fuselabcreative.com/dashboard-design-system/`
- Discord desktop overlay notes:
  `https://www.howtogeek.com/discord-desktop-better-game-overlay-themes/`
