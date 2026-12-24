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

The surfaces step up in small layers: `--bg` is the panel and chart base,
`--raise` is the header and footer, `--card` is a card or a tile, and
`--card-2` is a quiet inset such as a checkbox or a detail box. Each card has
a 1 px border and a 3 px state rail drawn inside the left edge. Live, ready
and claimed cards also get a soft tint (`--live-bg`, `--ready-bg`,
`--done-bg`). No gradients and no glow.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `--bg` | `#0f141b` | `#f3f5f8` | panel and chart base |
| `--raise` | `#151c26` | `#ffffff` | header and footer |
| `--card` | `#18212d` | `#ffffff` | cards, chips, tiles |
| `--card-2` | `#131a24` | `#f7f9fb` | inset boxes, checkboxes |
| `--line` | `#2a3647` | `#d3dbe5` | borders and rules |
| `--line-soft` | `#1f2a38` | `#e4eaf1` | quiet dividers |
| `--line-strong` | `#3a4a60` | `#b9c5d3` | hover borders, checkbox edge |
| `--ink` | `#edf2f8` | `#17212d` | main text |
| `--mut` | `#a7b4c6` | `#4b5a6d` | meta text |
| `--dim` | `#7e8da2` | `#5c6c80` | quiet labels |
| `--acc` | `#5ad1c0` | `#0f766e` | start, running, focus |
| `--gold` | `#f0bd63` | `#946200` | Orbs, ready, claim |
| `--green` | `#7fe0a6` | `#1c7a4c` | claimed, done |
| `--red` | `#ff9d9d` | `#b42318` | stop, errors |
| `--track` | `#111923` | `#e8edf3` | progress and chart tracks |
| `--live-bg` | `#14262a` | `#eef7f6` | live card tint |
| `--ready-bg` | `#221d14` | `#fbf6ec` | ready card tint |
| `--done-bg` | `#151f19` | `#f0f7f2` | claimed card tint |

Each state colour also has a soft line token (`--acc-line`, `--gold-line`,
`--green-line`, `--red-line`) for pill and chip borders. The rgb theme keeps
the dark base and moves one hue across the accent, the frame, the title and
the live tint. Reduce motion freezes the hue at 95.

## Type

- Title: Georgia 16.5 px, weight 600, tight tracking.
- Quest name: system sans 13 px, weight 600.
- Meta and stats: system sans 10.5 px.
- Section labels: system sans 10 px, weight 700, small tracking.
- Buttons and chips: system sans 10 to 10.5 px, weight 600.
- Status pills: system sans 9 px, weight 700, round.
- Log and version: monospace 9.5 to 11 px.

Buttons, chips and labels are lowercase. Numbers use tabular figures so counts
do not jump.

## Layout

- Header: logo mark, title, version chip, deadline chip and one row of
  buttons. Start is the filled accent button with a play mark. Stop turns red
  and gets a stop mark when a run is live. Copy, Info and Hide are quiet
  buttons. Light and Advanced are toggle chips; the theme chip has a small
  colour dot. Simple hides the disabled Stop button, Copy and Info, so the
  row is Start, Light, Advanced and Hide; Stop appears when a run is live.
- Cards: a rounded box with a 1 px border and a 3 px state rail. The checkbox
  is a rounded square drawn by the panel; the check mark follows the theme and
  a checked box gets a soft accent ring. The icon tile and the round status
  pill use the same colour. The progress bar is 6 px tall with round ends.
  Pin, hide, details, code and link are small quiet chips under the meta line;
  they brighten when the card is hovered. In Simple, the pin and hide chips
  are hidden and details stays. A ready claim pill is a filled gold claim pill
  so the claim action stands out. The `code` chip shows only on a claimed reward-code
  quest. The `link` chip shows only on a manual quest with a CTA link or an
  old quest with `get_game_link`, and it copies that link. A quest with
  `colors.primary` shows a small brand dot before its name. A quest with
  `assets.game_tile` (or the dark or light tile) shows the game image from the
  Discord CDN in the icon tile; the light theme uses `game_tile_light` and the
  dark and rgb themes use `game_tile_dark`, then `game_tile` and the other
  tile. A placeholder, bad path or broken image keeps the plain icon. The
  theme button re-renders the cards so the icon swaps at once. An open details
  box is a quiet inset card with a 48 px reward image on the right when the
  reward has an image asset; a placeholder, video asset, bad path or broken
  image adds no image.
- Chart (Advanced): the Next up card sits on top with a quiet Show button.
  The four state tiles are filters with a colour edge that matches the bar.
  The filter row, name box (with a search mark) and More stats card follow.
  The name box takes its own row and the filter chips wrap under it. The time
  budget card uses the same card shape as the other tiles.
- Footer: the count line spans the full width and starts with a teal dot. The
  next deadline and closing soon lines span the full width. In Simple, the
  footer keeps the count, the next deadline when there is one, the closing
  soon line when a quest ends soon, the pending/claimed line and the ready to
  claim line when a reward is ready. Empty closing, ready and next lines are
  hidden in Simple. In Advanced, the other stats sit in two columns (time
  left, history, today Orbs, streak, Orbs open, queue line, balance) and the
  tool buttons sit in `#dqc-tools`, one row that scrolls sideways. The count
  line adds `QUEST ACCESS SUSPENDED` for a store or API suspension and
  `ENROLMENT BLOCKED` for an enrolment block; its title names the date. When
  any quest pays a Nitro bonus, the count line and the Orbs bar also show the
  total with Nitro (`300 Orbs · 340 with Nitro`). The Orb goal ladder includes
  `2800` with the `Nitro credit` note and the title `Nitro credit costs 2,800
  Orbs`.
- Dialogs: Check my setup, panel prefs and claim history cover the panel with
  a full-height sheet. The title is larger, the rows have more room and the
  close button is the primary action. The history empty state is a dashed
  card.
- History rows: each row is a card with the quest name and a mono line for
  the local date, time and Orbs. The `sync` button reads the claimed quests
  from Discord and adds the missing ones; it works with the client API or the
  web session. The clear button turns red after the first click and waits for
  the second.

## Simple and Advanced

Simple is the default and is truly simple. It hides the chart, the queue, the
log, the Copy and Info buttons, the disabled Stop button, the pin and hide
chips on cards and the extra footer stats. Empty closing, ready and next lines
are hidden in Simple, so the footer only shows what is true now. Advanced
shows every control and stat: the Next up card, state tiles, filters, search,
More stats, time budget, queue, log, extra footer stats and the tools row.
The header toggle names the next mode, keeps its `aria-pressed` state and
saves the choice under `dqc-mode`.

## States and feedback

- Running: the Start button is disabled and shows a pulsing dot. The Stop
  button turns red. The live card gets a teal rail, a teal tint and a pulsing
  pill dot.
- Ready to claim: gold rail, gold icon, filled gold claim pill and gold
  progress bar.
- Claimed: green rail, green icon, green pill, green progress bar and a
  muted name so the card recedes.
- Hover: cards brighten their border and background without moving. Buttons
  and state tiles lift 1 px. Pressed controls go down and scale to 0.97.
- Empty: a dashed card with a clear title, one short line and a reset button.
- Focus: a Focus jump draws a short teal ring around the card.
- Loading: the split line turns teal and gets a pulsing dot.
- Errors: the split line turns red, gets a dot and stays clickable to read
  quests again.
- Claim all: the first click arms the button in gold and reads
  `confirm claim all (N)`. The second click claims.
- The footer highlights a closing-soon line, ready Orbs and today Orbs only
  when they have a value.
- The notify toggle turns gold when desktop notifications are on. The balance
  reads `balance —` until a number is known.
- The `qc` chip after Hide uses the panel theme tokens in dark, light and rgb.
- A completed quest with no claim shows the gold `CLAIM` pill; a click claims
  the reward, and the tooltip reads `Claim the reward`. A claimed quest never
  shows `CLAIM`; a failed journal entry is cleared when the quest shows claimed.
- The Advanced tools have a `hide activity` toggle. When on, it turns
  Discord's `Display current activity as a status message` setting off while a
  stand-in game runs and puts it back on Stop, on pagehide or on the next load
  after a crash. With no user settings module the log says
  `hide activity needs the Discord desktop settings · skipped`.
- The name filter also matches game titles, publishers and task titles. Details
  show `by <publisher>` when the publisher adds something new.

## Accessibility

- Every control has a visible focus ring in the accent colour.
- Header buttons have `aria-label` text. Theme and mode labels follow the next
  choice. The header actions and the Advanced tools are named toolbars, and
  the footer is a named region.
- The panel sets `color-scheme` for dark and light, so scrollbars and inputs
  match the theme.
- Text contrast is at least 4.5:1 in both themes. The old light-theme Stop
  button was 1.26:1 and is fixed.
- Reduce motion turns off every animation and transition.
- The log, dialogs and scroll area use `overscroll-behavior: contain`.

## Renders

`docs/renders/` holds the full-page renders from `tools/panel-renders.js`:
`panel-1920x1080.png`, `panel-1440x900.png`, `panel-1366x768.png`,
`panel-390x844.png`, the time budget set `budget-*.png`, `rgb-1920x1080.png`,
and the UI pass set: `advanced-1440x900.png`, `light-1440x900.png`,
`details-1440x900.png`, `doctor-1440x900.png`, `prefs-1440x900.png`,
`history-1440x900.png`, `empty-1440x900.png` and `advanced-390x844.png`.

## Card text

The card meta line shows the reward in plain words. Orb quests show the base
amount and, when Discord sends a Nitro amount, the bonus too:
`200 Orbs · 240 with Nitro`. Quests without Orbs name the reward:
`collectible: Goose Thug`, `reward code: Orange Buddy Jetpack`,
`in-game item: Methane Mask` or `Nitro trial: 1 day of Nitro`. A quest with no
reward adds nothing. A completed unclaimed quest with `rewards_expire_at` adds
`claim by 2h` (or the matching hours, days or minutes) or `claim window ended`
to the meta line. The reward filter cycles `all`, `orbs`, `code`,
`collectible`, `nitro`, `ingame` and `other`; a reward code, collectible,
Nitro trial and in-game reward each have their own filter, and the empty view
names the active filter. A `PLACEHOLDER` quest, app, game, publisher, task or
reward name is skipped: a quest name falls back to the game title, a real app
name or the quest id, and details hide placeholder app, game and publisher
names. A task title that starts with `[` (like `[Prod] Full-moon`) is skipped
so details show the real task description. A Nitro trial reward without a name
uses its `quantity` field (`3 days of Nitro`).

The `details` line shows the task type and target, the app, the reward,
`starts <date>` when the quest has not started yet, the end date,
`claim by <date>` when `rewards_expire_at` is set, the enrolled and
claimed dates, `code <value>` after a reward code is fetched, and a short note
for tasks the script cannot drive: `link your
Xbox account`, `link your PlayStation account`, `finish in the Discord mobile
app`, `go live with a friend in a call`, `credited by the activity`,
`credited by the game`, `credited by the app`, `finish this quest in the
app`, `no app id · finish by hand` or `join a voice channel first`. A quest
the script cannot drive also shows its CTA link (`cta: Get Tickets ·
https://...`), and a CTA subtitle sits between the label and the link
(`cta: Get Tickets · In Theatres Christmas Day · https://...`). An old quest
with no CTA config shows its `get_game_link`, and an old quest shows its
`application_name` as the app. A quest with `cosponsor_metadata` adds
`co-sponsor <name>`. A supported quest adds no CTA link. When Discord sends a
task title or description, the note shows it, and
`account_link_instructions` adds `link your account first`. A reward with
`approximate_count` adds `limited ~300,000`, a tiered reward adds
`tiered · 2 tiers`, and a claimed tier adds `claimed tier 2`. A quest with
feature 36 (`MOBILE_ACTIVITY_QUEST`) says `finish in the Discord mobile app`
and its pill title says `Needs the mobile app`. A video quest
shows its video title from `task.messages.video_title` or
`config.video_metadata.messages.video_title`. Details show `game <game_title>`
from `config.messages.game_title` (or `gameTitle`) when it adds something: a
video quest with app `Discord` shows the game name instead of `app Discord`, a
test app name like `[Prod] Full-moon` is hidden, and a game title that matches
the app or quest name is not repeated. A quest that has
not started yet gets a `SOON` pill whose tooltip starts with `Starts <date>`.
When a claim reply carries a reward code, the code is stored, logged and
copied at once; when the reply has no code, the panel reads
`GET /quests/<id>/reward-code` right away.

A claim that Discord answers with a captcha (`captcha_key` or
`captcha_sitekey`) is not retried: the log says `claim needs the captcha for
<name> · claim it in the Discord Quests tab` and the card keeps the `CLAIM`
pill. A skipped quest pill says `UNAVAILABLE` and its tooltip reads `This
quest is skipped for now`. A game quest with no progress for 3 minutes closes
its stand-in and logs `no progress from Discord for <name> · game closed`; a
shared stand-in stays while another quest on the same game still wants it.
`Info` logs `diagnose: modules native`, `vencord` or `none`, and with no
modules it names Discord Phoenix (`Discord Phoenix has no webpack · use the
Electron client or the web userscript`).

The setup check shows an `Excluded quests` row with the count from
`GET /quests/@me` (or `none`), and the `Quest access` row reads the store and
the API suspension fields. The daily line says `cap 3 (13-17)` because
Discord's three-a-day cap applies to ages 13 to 17. Claimed quests from
`GET /quests/@me/claimed` are added to the local history with their real
claimed time and Orbs.

## Game stand-in

The game lane counts games, not quests. Two quests on the same application
share one stand-in and one lane slot, and the lane line shows
`Game 1/1 · 2 quests` while both are active. Before a stand-in starts, the
panel reads the public application list for the app id and uses the real game
name, icon, exe name, exe path and command line. The exe picker skips test
builds and launchers, prefers a bare exe and does not double a rooted folder.
With no client API or a failed read, the stand-in keeps the name-based
fallback. The game lane waits for the join before it starts a stand-in: an
unjoined quest gets no fake process, a captcha join leaves none behind, and a
good join fills the lane right away. An active game or stream quest shows the
`RUNNING` pill and the live card style, and counts as running in the chart.
Stop clears the stand-in table, so Start in the same page creates and announces
the stand-in again. The `hide activity`
toggle flips Discord's `status.showCurrentGame` off while a stand-in is alive
and restores it when the last one closes, on Stop and on pagehide; a restore
marker in localStorage lets the next load put it back after a crash.

## Content notes

The card meta and progress bar read quest progress from a Map or a plain object,
and a video progress reply paints the new value at once. A quest with more than
one task key and `join_operator: "or"` reads the best progress across its task
keys. Enroll and heartbeat replies merge the returned quest user status, and a
completed activity stops beating. The pill tooltip and task note name both
consoles when a quest has Xbox and PlayStation tasks. Details add
`reward expires <date>` and `code expires <date>` when Discord sends those
dates. A premium permanent reward adds `Nitro keeps it`, a premium extension
with a date adds `Nitro until <date>`, and a premium extension without a date
adds `Nitro lasts longer`. The name box also matches the reward name. A fresh `GET /quests/@me`
clears an old API block, suspension or excluded count, and Start clears the old
API state before the suspension check. When the client API is missing or fails,
`GET /quests/@me/claimed`, `GET /quests/<id>/reward-code` and
`GET /applications/public?application_ids=<id>` are read from `/api/v9` or
`/api/v10` with cookies. A claim reply with no code fetches the reward code
right away. `copy plan` adds `claim by ...` or `claim window ended` to ready
quests. On an account switch the balance starts at `—` until the new account
is read, and old reward codes, alerts, API state, retry state, stream key and
session lines are cleared.

A quest read from the Quests page DOM gets its public config from
`GET /api/v9/quests/<id>` or `/api/v10/quests/<id>` with no cookies, so the
card shows the real name, task target, base Orbs, Nitro Orbs, claim deadline
and end date. A done activity shows `DONE` even when it is blocked, a done
unclaimed activity shows `CLAIM`, and a beating activity shows `RUNNING`.
Only a joined activity beats. The join and claim queue waits for the last
request before the gap timer, and Stop clears it. Claim history keeps the
real `claimed_at` time and Orbs, and a claimed row without `claimed_at` uses
the quest end date. A failed game data read retries, the balance falls back
to `/api/v9`, and Start stops with a clear line when the client API is
missing. The setup check counts quests loaded from the client API.

Details show how to redeem a reward: `redeem: <how>` from
`redemption_instructions_by_platform` and `redeem at <link>` from
`redemption_link`, with placeholder text skipped and a `{reward_code}` link
filled with the stored code. The steps follow the reward code platform first,
then the cross-platform step; when the platform is unknown and the quest has
no cross-platform step, details list the platforms the reward works on
(`redeem on Xbox, PlayStation, PC`). A fetched reward code keeps its platform
and tier, so details show `code <code> · Xbox · tier 2` (or `PlayStation`,
`Switch`, `PC`). A new unclaimed quest sends one desktop notification with its
name, reward and end time (`New quest` or `N new quests`); the first list and
an account switch take a quiet baseline, a new quest that is already ready
sends only the ready note, and a note for more than one new quest adds
`+N more`. A game with no Windows exe in Discord's
public list logs `no exe listed for <name> · Discord may need the real game`
and details show `no exe listed · Discord may need the real game`.

A claim follows Discord's reward modal. A reward code claims from the reward
modal (`location: 25`) and picks platform `0` when the list has cross-platform,
else `4` (PC) when the list has PC, else the first valid platform. An in-game
reward claims with the first configured platform, and every other reward
claims cross-platform from Quest Home (`location: 11`). A `260010`
already-claimed reply counts as done, logs
`already claimed <name>` and is not retried. A claim reply with a nested
`user_status`, `userStatus`, `quest_user_status` or `questUserStatus` claimed
time is read. An old reward code quest reads `reward_code_platforms` when
`rewards_config.platforms` is missing, and details show the platform list
beside the redemption text when it adds something. Tiered Orbs keep the base
and Nitro amounts apart: `orbsOf` uses the base tier amount and `orbPair`
picks the higher Nitro amount when two tiers share the same base.

An old quest with no reward-level redemption steps reads
`config.messages.reward_redemption_instructions_by_platform` for the
`redeem: ...` line. When a reward has no steps and no link, `redeemText` uses
the co-sponsor redemption steps. A manual quest card has a `link` chip that copies its CTA link and logs
`cta link copied for <name>`. A quest with `colors.primary` shows a small
brand dot before its name; a missing or bad color adds no dot. A Nitro amount
equal to the base amount adds no `with Nitro` suffix. An already-claimed
`260010` reply is read from `err.code` too, not only `err.body.code`.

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

- Linear design system colours, type and surfaces:
  `https://brands.nickharty.com/linear`
- Linear UI redesign notes (density, hierarchy, calm chrome):
  `https://linear.app/now/how-we-redesigned-the-linear-ui`
- Atlassian elevation and interaction states:
  `https://atlassian.design/foundations/elevation` and
  `https://atlassian.design/components/tokens/all-tokens`
- Dribbble dark dashboard reference:
  `https://dribbble.com/shots/27018971-HR-Management-Dashboard-Dark-Mode-UI-Design`
- Mobbin progress indicator patterns:
  `https://mobbin.com/explore/mobile/ui-elements/progress-indicator`
- Task row notes (checkbox, title, meta, status colour):
  `https://wunderui.com/components/task-row` and
  `https://madegooddesigns.com/inspiration/ui/list-view`
- Discord design tokens and type scale: `https://www.designmd.co/d/discord`
- Vercel Web Interface Guidelines:
  `https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md`
- Dashboard hierarchy and density notes:
  `https://www.uxpin.com/studio/blog/dashboard-design-principles/` and
  `https://fuselabcreative.com/dashboard-design-system/`
- Discord desktop overlay notes:
  `https://www.howtogeek.com/discord-desktop-better-game-overlay-themes/`
