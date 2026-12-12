# Panel map

The console build is one IIFE. The source keeps the work in short functions so
a reader can find one job at a time.

## Files

| File | Holds |
| --- | --- |
| `src/00-header.js` | Banner, IIFE opening, strict mode. |
| `src/10-setup.js` | Version, state, saved ids, account key, retry helpers. |
| `src/20-client.js` | Webpack lookup, quest accessors, request queue. |
| `src/30-panel.js` | Shadow root, stylesheet, log, drag, hide, bubble. |
| `src/40-work.js` | Quest cards, order, progress, weekly and monthly summaries. |
| `src/45-work-lanes.js` | Enrol, video, claim, game patch and activity work. |
| `src/50-lanes.js` | Game and activity lanes, pulse loop, console API, boot. |

## Work functions

| Function | Job |
| --- | --- |
| `etaText` | Seconds left for one task. |
| `totalLeftSeconds` | Seconds left for the selected queue. |
| `finishClockText` | Local clock time for the queue end. |
| `dailyQuestCount` | Completed quests today. |
| `weeklyQuestCounts` | Seven daily counts, oldest first. |
| `weeklyStreak` | Days in a row with a claim. |
| `weeklyQuestText` | Seven-day line, including the top weekday. |
| `monthlyQuestCounts` | Four weekly counts, oldest first. |
| `pillState` | Button label and state for one quest. |
| `cardFor` | One quest card. |
| `signature` | Small state key for a safe repaint. |
| `render` | Queue, chart and summary paint. |

## Work lanes

`45-work-lanes.js` owns the actions: `enrol`, `video`, `claim`, `game` and
`activity`. Each action opens a lane, waits for its own timer and returns one
result. `50-lanes.js` runs the game and activity lanes and the pulse loop.

## Data flow

1. `20-client.js` reads the quest list.
2. `40-work.js` turns it into cards and summaries.
3. A click or the pulse loop calls one lane in `45-work-lanes.js`.
4. The lane updates the journal or the quest progress.
5. `render` paints the new state.

The build joins the fragments in the listed order. The file is one paste
because the Discord console runs one script, not an installer or a module
loader.
