# Round 74 research — OR task progress, reply status merge and web claimed history

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256 as round 10).
   - `POST /quests/{quest.id}/enroll` returns a Quest User Status object. The
     script used to ignore that reply and set the join time to the local clock.
   - `POST /quests/{quest.id}/heartbeat` returns a Quest User Status object.
     The script read only `progress` and ignored `completed_at` and other
     fields. A completed activity could keep beating until the next pulse.
   - `POST /quests/{quest.id}/video-progress` also returns a Quest User Status
     object. Round 10 merged it inline; enroll and heartbeat still did not.
   - Quest Task Config has `join_operator` (`and` or `or`). For `or`, the user
     completes the task set when at least one task is complete. The script read
     only the chosen task key, so progress credited to another key read as 0.
   - `GET /quests/@me/claimed` returns claimed quests. The web userscript has
     no client API module, so the claimed history sync returned an empty list.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 raw quests, 1,421 unique ids, 0 duplicates, 0 new ids and 0 gone
     ids since round 10.
   - 781 quests have more than one task key. All 781 use `join_operator: "or"`.
     522 pair `WATCH_VIDEO` with `WATCH_VIDEO_ON_MOBILE`, 164 pair
     `PLAY_ON_XBOX` with `PLAY_ON_PLAYSTATION`, 257 pair desktop play with a
     console key, and 1 pairs desktop play with a stream key.
   - 3 quests use `join_operator: "and"`; none has more than one task key.
   - No campaign, multi-quest, shelf or bonus reward field appears in the
     dataset or in the docs.
3. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit 1d6c372 on
     2026-12-09; open issues #118, #117, #116, #115, #114; no new issue or
     commit since round 10.
   - Herzchens/QuestUI: latest commit 27b0237 on 2026-12-15; PR #42 open.
   - mitsuki31/QuestFlow: latest commit 980f79d on 2026-12-21; PR #10 open.
   - 2geeky/phoenix-quest-completer: latest commit 01f5017 on 2026-12-23;
     PR #11 merged or closed; issues closed.
   - SimplyMar/Playmark: latest commit c3b1b36 on 2026-12-23; release 1.6.0.
   - lightopx/light rebranded to Quests Complete 0.14.0 on 2026-12-23. Its
     README is Spanish and its features use a token, a region proxy and a
     third-party quest catalog. The script does not copy those features.
   - No new quest tool or new quest API field was found.
4. Web searches and public pages.
   - Discord Multi-Quests press release, Video Quests press release, Discord
     Quests FAQ, Activity Sharing FAQ, December 14 patch notes and December
     22 update: no new quest endpoint or field.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **OR task progress**: `taskOf` keeps the task key list and `join_operator`.
  `questValue` reads the chosen key and, for an `or` quest with more than one
  key, returns the best value across all task keys. An `and` quest keeps the
  chosen task value. This fixes the card, percent, ETA, filters, video clock,
  game stall clock and activity beat value for 781 quests.
- **Reply status merge**: one `mergeStatus(quest, raw)` helper reads a direct
  or wrapped `quest_user_status`, `user_status`, `questUserStatus` or
  `userStatus`, or a body with progress or dates. Video progress, enroll and
  heartbeat replies use it. A join reply keeps the server join time and
  progress. A heartbeat reply updates progress and completion at once; a
  completed activity stops beating and sends the terminal beat.
- **API state reset**: `noteBlock` now treats each fresh `GET /quests/@me`
  response as the full answer: an absent or null enrolment block, suspension
  date, suspension flag or excluded list clears the old value. `resetApiState`
  clears all four fields. Start calls it before the suspension check, and an
  account switch clears the API state, retry state and stream key.
- **Web claimed history**: `claimedRows` parses the claimed list. When the
  client API is missing or fails, `claimedQuests` reads
  `/api/v9/quests/@me/claimed` and then `/api/v10/quests/@me/claimed` with
  cookies and no cache. The web userscript now syncs claimed history.
- **Claim deadline on ready cards**: `claimByText` adds `claim by 2h` or
  `claim window ended` to the card meta line for a completed unclaimed quest
  with `rewards_expire_at`.
- **Game quests show RUNNING**: the pill live check now includes
  `activeGames.has(quest.id)`, so an active game or stream quest shows the
  `RUNNING` pill and the live card style, and counts as running in the chart.

## Checks

- `tools/round443.test.js` covers OR progress (plain and Map), AND progress,
  enroll and heartbeat reply merge, API state clear and reset, account switch
  reset, web claimed fallback, claim deadline text and game RUNNING pill.
- `tools/check.js` carries new invariants for the new helpers.
- `npm run check` and `npm run test:coverage` pass.
- Renders are refreshed in `docs/renders/`.
