# src/

One IIFE, seven fragments, concatenated in this order by `tools/build.js`.

Users get one file. The fragments are line ranges of that same scope, not ES
modules: they share one lexical scope and must stay in the listed order.

| Fragment | Owns |
| --- | --- |
| `00-header.js` | Banner comment, IIFE opening, strict mode. |
| `10-setup.js` | Version, cadence constants, state, saved ids, account, defaults, retry helpers. |
| `20-client.js` | Webpack module lookup, quest and task accessors, the request queue. |
| `30-panel.js` | Shadow panel, CSS, log, drag, hide, bubble. |
| `40-work.js` | Quest cards, ordering, progress, tally and panel render. |
| `45-work-lanes.js` | Enrol, video, claim, game patch and activity beat work. |
| `agent.js` | Repo agent core: observe, decide, act, learn, cycle, report line, recency and context scoring, time decay, block cooldown, streak penalty, context streak penalty, streak decay, explore bonus, check test sync, duplicate check cleanup, workflow pin checks, lock metadata sync, lock dependency sync and the browser namespace. |
| `50-lanes.js` | Game and activity lanes, pulse loop, console API, boot. |

`npm run build` rewrites `discord-quest-completer.js`; `npm run check` fails if
the committed artifact does not match these fragments byte for byte.
