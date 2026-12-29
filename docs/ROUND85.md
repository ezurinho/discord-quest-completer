# Round 85 research — game data from /games, game icon hash and game ETA

Date: 2026-12-29

## Sources

1. Discord Userdoccers, `game.mdx` (Games resource, fresh fetch).
   - `GET /games?game_ids=<ids>` returns a list of game objects for 1 to 25
     application ids. `GET /games/<id>` returns one game object.
   - A game object carries `id`, `name`, `icon_hash`, `aliases` and
     `executables` (each with `os`, `name` and `is_launcher`).
   - The old `/applications/public?application_ids=` reply is an application
     list, not the game detection list.
   https://docs.discord.food/resources/game
2. Discord Userdoccers, `quests.mdx` (fresh fetch, same fields as round 84).
   - `task_config_v2.tasks.<KEY>.applications[0].id` is still the app id.
   - `rewards_config.rewards[]` still carries `type`, `orb_quantity`,
     `premium_orb_quantity`, `quantity`, `asset`, `asset_video`,
     `approximate_count`, `expiration_mode`, `expires_at` and
     `expires_at_premium`. No new task type or reward type.
   https://docs.discord.food/resources/quests
3. ListeningKit docs, `discordApiGames` (a captured request and reply).
   - `GET https://discord.com/api/games?game_ids=363445589247131668` answers
     an array with `id`, `name`, `aliases`, `icon_hash` and `executables`
     (`os: "win32"`, `name`, `is_launcher`).
   https://log.listeningkit.com/docs/howItWorks/platforms/discord/background/discordApiGames
4. nyxxbit/discord-quest-completer (Orion), v4.12.0 on 2026-12-28, commit
   `264351f` and merge `a5d160b`.
   - "Discord took the executables out of the endpoint Orion read them from
     in December 2026, so every game got a made-up path... Orion now makes
     the request the client itself makes when it sees a game." The code asks
     `GET /games?game_ids=<appId>` and reads `name`, `icon_hash` and
     `executables`.
   - "The 25 minute limit of a game quest counts from its last credit, and
     the userscript's panel no longer counts seconds for a quest that is
     waiting its turn."
   https://github.com/nyxxbit/discord-quest-completer
5. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,445 quests, 3,774,302 bytes, SHA-256
     `e2df52fa727cb32a7eea138eb5e0863f3a784329758045dae4a60491cd037822`
     (round 84 had 1,421 quests and 3,713,530 bytes).
   - Reward types: 1,074 Orbs, 235 collectibles, 110 reward codes, 14 Nitro
     trials, 1 in-game item and 3 without a type. Task keys: `WATCH_VIDEO`
     654, `WATCH_VIDEO_ON_MOBILE` 688, `PLAY_ON_DESKTOP` 431,
     `PLAY_ON_PLAYSTATION` 231, `PLAY_ON_XBOX` 155,
     `ACHIEVEMENT_IN_ACTIVITY` 124, `PLAY_ACTIVITY` 4,
     `STREAM_ON_DESKTOP` 1 and `ACHIEVEMENT_IN_GAME` 1. No new task type or
     reward type.
   - New config fields in the scan: `variants` (2 quests), `experiments` (60),
     `supplementary_application_ids` (2), `in_game_quest_config` (2, null),
     `stream_duration_requirement_minutes` (2, 15) and `quest_id` (2). None
     changes the game data path.
6. Discord Update, December 22, 2026.
   - Phoenix, the rewritten native client, is in Nitro early access under
     Settings > Phoenix. No quest API change.
   https://discord.com/blog/discord-update-december-22-2026
7. Discord Multi-Quests press release, December 9, 2026.
   - Multi-Quests groups several quests in one campaign with a bonus for the
     full set. No new quest field in the public payload.
   https://discord.com/press-releases/discord-introduces-multi-quests-a-new-advertising-format

## What changed

- **Game data from `/games`**: `loadGameData` asks
  `GET /games?game_ids=<id>` first, then
  `GET /applications/public?application_ids=<id>` when `/games` fails or
  lists no Windows exe. The web fallback tries `/api/v9` and `/api/v10` for
  both paths with cookies and no cache. A row with a Windows exe wins; a row
  without one still gives the name and icon. `gameRow` and `hasWinExe` keep
  the two checks in one place.
- **Game icon hash**: `gameDataFrom` reads `icon_hash` and `iconHash` as well
  as the old `icon` field, so the stand-in keeps the game icon from `/games`.
- **Game ETA only while live**: `pillState` shows the ETA only for a running
  quest or for a selected, enrolled quest that is not a game waiting for a
  lane slot. A game quest that waits for a slot, or any unselected quest, no
  longer shows `~N min left`. A live game quest and a selected video quest
  keep their ETA.
- Tests: `tools/round455.test.js`; updated `tools/round437.test.js`,
  `tools/round444.test.js`, `tools/round445.test.js`, `tools/check.js`,
  `package.json` (check script and `test:round455`), version pins in
  round427–454.
