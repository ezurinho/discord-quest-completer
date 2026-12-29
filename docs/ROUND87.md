# Round 87 research — shared game turn credit limit, auto claim pacing and game data re-announce

Date: 2026-12-29

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 88,228 bytes, SHA-256
   `1401231520c5dfdd1eed6df88417cd7e4e55712526d8128199c01dd0685cf406`).
   - Same fields and endpoints as rounds 83 to 86: no new quest field, task
     key, reward type or endpoint.
   https://docs.discord.food/resources/quests
2. nyxxbit/discord-quest-completer (Orion), v4.12.0 on 2026-12-28, release
   notes and code (`src/quests/gameSession.ts`, `src/quests/questManager.ts`,
   tests at tag `v4.12.0`).
   - Quests on one game share one session, and the Discord client credits
     them in turns.
   - `MAX_TIME = 25 * 60 * 1000` is counted from the last credit, not from
     the start: "Measured from the last credit, not from the start: quests
     of one game take turns at it, so three of 15 minutes each finish long
     after 25 minutes of a healthy session." Its test credits a shared
     quest every fifth minute for 40 minutes (healthy), then 24 minutes
     with no credit (healthy), then 25 minutes with no credit (fails).
   - `HEARTBEAT_GRACE = 90s` covers the first credited beat; five failed
     beats in a row give up.
   - `gameSession.ts` announces a game again when a quest joins a live
     session (done in 4.56.0). The tail counts from the last completion,
     which our per-quest tail already matches.
   - The panel asks on every tick whether a quest waits its turn instead of
     deciding only when a heartbeat arrives.
   https://github.com/nyxxbit/discord-quest-completer
3. Public quest dataset `https://api.discordquest.com/api/quests` (fresh
   download, 3,774,302 bytes, SHA-256
   `e2df52fa727cb32a7eea138eb5e0863f3a784329758045dae4a60491cd037822`,
   same scan as rounds 85 and 86).
   - 1,445 quests, 1,430 `or` tasks and 3 `and` tasks; task keys and reward
     types are the same as round 86.
   - `task.type` mirrors the task key on all 2,289 tasks; no new field to
     read.

## What the code audit found

- `pumpGames` closed a shared game quest after 3 minutes with no progress
  of its own, even while another quest on the same app was being credited.
  With Discord crediting shared quests in turns, a healthy waiting quest
  was marked skipped and its card showed an ETA it could not meet.
- There was no 25 minute limit counted from the last credit, so a quest
  that never got a turn kept its stand-in forever while the other quest
  took all the credit.
- Auto claims from `render()` called `claim()` directly instead of
  `queueClaim()`, so two quests that became ready together were claimed
  back to back with no 2.5 to 6.5 second gap. `queueClaim` also did not
  return the claim promise, so the action queue moved on before the claim
  finished.
- Game data arriving after a stand-in was announced updated the stand-in
  object, but the client was not told to read it again, so the fallback
  name and exe could stay indexed.

## What changed

- **Shared game turn**: `gameWaiting` marks a quest as waiting while
  another quest on the same app got credit after its last credit (or
  activation) and still needs progress. A waiting quest skips the 3 minute
  stall close and gets a fresh 3 minute turn clock when the other quest
  stops. Its card says `waiting turn` instead of an ETA, and the render
  signature follows the waiting state.
- **25 minute credit limit**: `GAME_CREDIT_MS = 1500000` counts from the
  last credit (or activation). A quest with no credit for 25 minutes is
  marked skipped, its stand-in is released, and the log says `no progress
  from Discord for <name> in 25 min · skipped`. The pre-pass records all
  fresh credit before any stall check, so a quest that just got credit is
  the current turn for its shared stand-in.
- **Auto claim pacing**: the auto claim in `render()` uses `queueClaim`,
  and `queueClaim` returns the claim promise, so ready quests claim through
  the same 2.5 to 6.5 second action gap as joins and manual claims.
- **Game data re-announce**: when game data changes the stand-in name, exe
  name or exe path and is a known game, `activateGame` sends
  `RUNNING_GAMES_CHANGE` with empty `added` and `removed` lists again.
  Unknown data (no exe) and cached data that changes nothing send no extra
  event.
- Tests: `tools/round457.test.js`; updated `tools/check.js`,
  `package.json` (check script and `test:round457`), version pins in
  round427–456.
