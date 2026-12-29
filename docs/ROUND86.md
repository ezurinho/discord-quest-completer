# Round 86 research — enrolment block joins, refresh merge, shared game re-announce, claim before Start and game data retry

Date: 2026-12-29

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 88,228 bytes).
   - The quest list reply carries `excluded_quests` and
     `quest_enrollment_blocked_until` ("When the user can enroll in quests
     again").
   - The quest object still carries `task_config_v2` with per-key tasks and
     applications, plus rewards with `type`, `orb_quantity`,
     `premium_orb_quantity`, `quantity`, `asset`, `expiration_mode`,
     `expires_at` and `expires_at_premium`.
   - Endpoints: `POST /quests/{id}/enroll`, `POST /quests/{id}/claim-reward`,
     `POST /quests/{id}/heartbeat` and `POST /quests/{id}/video-progress`.
   https://docs.discord.food/resources/quests
2. nyxxbit/discord-quest-completer (Orion), v4.11.8 on 2026-12-27 and v4.12.0
   on 2026-12-28, code at commit `264351f`.
   - `Patcher.add` sends `dispatch([], [])` when the game pid is already
     running ("already running, so this only makes Discord look at its
     quests again"). A new quest on a live shared stand-in needs Discord to
     look at its quests again even when no new process starts.
   - The enrollment block comment: "Enrollment being blocked stops new
     quests; access being suspended stops everything."
   - `MAX_TIME: 25 * 60 * 1000`: a hard abort per task, counted from the
     last credit for GAME and STREAM.
   https://github.com/nyxxbit/discord-quest-completer
3. Public quest dataset `https://api.discordquest.com/api/quests` (local copy
   from round 85, 3,770,442 bytes, SHA-256
   `e2df52fa727cb32a7eea138eb5e0863f3a784329758045dae4a60491cd037822`,
   same scan as round 85).
   - 1,445 quests, 77 live quests at scan time.
   - Task keys: `WATCH_VIDEO_ON_MOBILE` 688, `WATCH_VIDEO` 672,
     `PLAY_ON_DESKTOP` 470, `PLAY_ON_PLAYSTATION` 250,
     `PLAY_ON_XBOX` 173, `ACHIEVEMENT_IN_ACTIVITY` 124,
     `STREAM_ON_DESKTOP` 7, `PLAY_ACTIVITY` 5,
     `ACHIEVEMENT_IN_GAME` 1, plus one junk `win` key.
   - Reward types: 1,074 Orbs, 238 collectibles, 121 reward codes, 14 Nitro
     trials, 1 in-game item and 3 without a type.
   - `supplementary_application_ids` (2), `variants` (2),
     `stream_duration_requirement_minutes` (2) and `quest_id` (2) appear on
     old quests only. Feature 38 (`NO_PREMIUM_ORBS_PERK`) is absent; feature
     44 appears on the 77 live quests; the highest feature id is 47. No new
     task type or reward type.
4. Web search and fetch hit the daily limit (500 requests, resets 00:00 UTC
   2026-12-30), so this round used local files and raw GitHub reads only.

## What the code audit found

- `runOnce`, `pulse`, the video lane and `beat` replaced `state.quests` with
  the `refreshQuests` list. A DOM row had no task config and a partial row
  had no progress, so a refresh could drop the old config, progress, join
  time or completion time.
- `runOnce` queued joins for unjoined quests even when
  `questEnrollmentBlockedUntil` was in the future, and `queueJoin` did not
  check the block. Each join failed, and a give-up deleted the seen mark so
  the next pulse adopted the quest and tried again in a loop. Ticking a card
  did not queue a join.
- `activateGame` returned early when a stand-in was already live, so a
  second quest on the same game sent no `RUNNING_GAMES_CHANGE` and Discord
  did not look at its quests again. Game data arriving did not repaint an
  open details box.
- A manual claim on a stopped panel sent a request and could mark the quest
  failed. An activity beat did not repaint its card until the terminal beat
  finished.
- A game with no listed exe stayed cached for the whole session, so a later
  `/games` row with a real exe never replaced the fallback name.

## What changed

- **Enrolment block joins**: while a block is live, `runOnce` skips new
  joins and logs `<N> quests waiting for Discord to accept new quests again`
  once. `queueJoin` and `enroll` drop a join while the block is live, and a
  blocked card pill title reads `Waiting for Discord to accept new quests`.
  When the pulse sees the block lift, it logs `Discord accepts new quests
  again · joining waiting quests` and queues the waiting selected quests.
  Ticking a card marks it seen and queues its join. A join that gives up
  after 2 retries keeps its seen mark, clears its retry count, logs `tick it
  to try again` and waits for a tick.
- **Refresh merge**: `mergeRefresh` merges each fresh row over the old one,
  keeps the old config when a DOM row has none, merges user status through
  `mergeStatus`, keeps old live rows on a DOM-only refresh and drops rows
  missing from a store refresh.
- **Shared game re-announce**: when a second quest joins a live stand-in,
  `activateGame` sends `RUNNING_GAMES_CHANGE` with empty `added` and
  `removed` lists. `activateGame` also repaints after game data arrives, so
  the missing exe note shows in open details.
- **Claim before Start**: `claim` logs `press Start first · claims run while
  the panel is started` when stopped and sends nothing. `beat` repaints the
  card as each heartbeat reply moves progress; a reply that completes the
  quest repaints when the terminal beat ends, so the claim stays after the
  terminal beat.
- **Game data retry**: an unknown game (no exe) is cached for five minutes
  (`GAME_DATA_RETRY_MS`) and then read again; a known game stays cached.
- Tests: `tools/round456.test.js`; updated `tools/check.js`, `package.json`
  (check script and `test:round456`), version pins in round427–455.
