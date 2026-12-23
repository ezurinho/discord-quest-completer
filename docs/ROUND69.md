# Round 69 research — claimed history sync and API suspension

Date: 2026-12-23

## Sources

1. nyxxbit/discord-quest-completer (Orion) README and changelog, v4.10.11 to
   v4.11.7.
   - v4.11.7: a quest accepted during a run starts as soon as its lane has
     room. The scheduler keeps scanning while workers run.
   - v4.11.6: when several accepted quests are the same game, the cycle says
     why more than one moves. Discord credits play time to the accepted ones
     while that game runs, so more than one card can move under a concurrency
     limit of one.
   - v4.11.6: a quest that never expires must not read as expired at the
     epoch when the store has no expiry helper.
   - v4.11.5: a quest counts as an Orb quest when any reward carries Orbs, not
     only the first, because Discord can list an in-game item ahead of them.
   - v4.11.4: the executable a spoofed game claims is the one the game
     actually ships. `pickExecutable` ranks test builds, launchers and entries
     that need an install directory guessed, and breaks ties by name so the
     answer is stable. Marvel Rivals reports `marvel-win64-shipping.exe`.
   - v4.10.13: the userscript and the plugin agree that a populated
     `taskConfigV2` wins over the legacy `taskConfig`.
   - v4.10.12: one failed heartbeat must not end a game quest; the watchdog
     re-arms on failure too.
   - v4.10.11: `STREAM_ON_DESKTOP` never finishes without a real Go Live, so
     stream sorts last of the desktop families.
   https://github.com/nyxxbit/discord-quest-completer
2. Discord Userdoccers, "Quests". `GET /quests/@me` returns `quests`,
   `excluded_quests` (partial quest objects with `id` and `replacement_id`)
   and `quest_enrollment_blocked_until`. `GET /quests/@me/claimed` returns
   `quests` with a claimed quest config (`messages`, `rewards` with
   `orb_quantity`, `name`, `type`) and `user_status` with `claimed_at`.
   `POST /quests/{id}/claim-reward` takes `location`, `platform`,
   `metadata_sealed` and `traffic_metadata_sealed`. `GET /quests/{id}/reward-code`
   returns the claimed reward code. Heartbeat `value` grows by the seconds
   since the last beat, up to 2 minutes at once, and needs an Electron
   user-agent.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
3. ListeningKit docs for `discordApiQuestsMe` and realphamdat's quest module.
   Both read `quest_access_suspended_until` and `is_quest_access_suspended`
   from the `GET /quests/@me` body beside `quest_enrollment_blocked_until`.
   https://log.listeningkit.com/docs/howItWorks/platforms/discord/background/discordApiQuestsMe
   https://github.com/realphamdat/phamdat-selfbot/blob/main/modules/extensions/quest/main.py
4. Masterain98/discord-quest-helper. Its quest store keeps `excludedQuests`
   and `questEnrollmentBlockedUntil` from the same response, and its HAR
   script counts `excluded_quests` and checks for
   `quest_enrollment_blocked_until`.
   https://github.com/Masterain98/discord-quest-helper
5. Herzchens/QuestUI. Shows base and boosted Orb amounts, a Nitro or Xbox
   Game Pass badge, and a "View Code" button that uses Discord's native lazy
   modal opener. Claim location 25 is the reward modal and 11 is quest home
   desktop.
   https://github.com/Herzchens/QuestUI
6. Discord Support, "Discord Quests FAQ". The daily cap of three quests per
   day applies only to ages 13 to 17, with a 24 hour countdown from the third
   quest. Adults have no daily cap.
   https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
7. Public quest dataset scan, `GET https://api.discordquest.com/api/quests`
   (read-only, no login), scanned on 2026-12-22: 1,419 quests. 467 game
   quests across 150 unique apps (about 3 quests per app), 390 with 1.20x
   Nitro, 369 without Orbs (236 collectibles, 121 reward codes, 14 Nitro
   trials, 1 in-game item), 1,407 with `rewards_expire_at`, 671
   `WATCH_VIDEO_ON_MOBILE`, 779 two-task, 3 `and`, 7 `STREAM_ON_DESKTOP`,
   124 `ACHIEVEMENT_IN_ACTIVITY`, 1 `ACHIEVEMENT_IN_GAME`, 2 tiered reward
   codes, 1 unknown `win` key, 0 `PLAY_ON_MOBILE`.
   https://discordquest.com/document/
8. awadul/discordquestmanager `api/questApi.ts`. Claim body is
   `{ platform: 0, location: 11, is_targeted, metadata_sealed: null,
   traffic_metadata_sealed }`, and the response can carry `code`,
   `claim_code` or `redemption_code`.
   https://github.com/awadul/discordquestmanager/blob/main/api/questApi.ts

## What 4.39.0 changes

- **Claimed history sync**: `claimedQuests` reads `GET /quests/@me/claimed`
  through the client REST API and maps each row to `{ id, name, orbs, at }`
  from `config.messages`, `config.rewards[].orb_quantity` and
  `user_status.claimed_at`. `syncClaimed` adds any quest missing from the
  local history with its real claimed time and Orbs, and logs
  `history synced: N claimed on Discord · M new` only when something new is
  added. `runOnce` and `retryRead` call it. `histAdd` takes an optional time.
- **API suspension and excluded quests**: `noteBlock` reads
  `quest_access_suspended_until`, `is_quest_access_suspended` and
  `excluded_quests` from the `GET /quests/@me` body. `suspendedUntil(mods)`
  takes the later future date of the store and the API, and the flag when
  either says suspended. `suspendedStop`, `doctorInfo`, `diagnose` and the
  Start check use it. The setup check adds an `Excluded quests` row and
  `Info` logs the excluded count.
- **Start date**: `questDetails` adds `starts <date>` when `startsAt` is in
  the future, and the `SOON` pill tooltip starts with `Starts <date>`.
- **Shared game log**: `activateGame` logs
  `same game: <name> · N quests on one stand-in` when a second quest joins
  the same application.
- **Daily cap wording**: the daily line says `cap 3 (13-17)` instead of
  `cap 3 (est.)`, and the tooltip already names ages 13 to 17.

## What 4.39.0 does not do

- No `executable_fingerprint` forging and no activity OAuth path.
- No captcha bypass: a refused claim still asks the user to press CLAIM on
  the card.
- No `STREAM_ON_DESKTOP` auto finish: it still needs a real Go Live with a
  friend.
- No `QUESTS_CREATIVES_CLAIM_REWARD` call: no payload shape is known.
- No age check: the panel cannot know the account age, so the daily line
  names the ages the cap applies to instead of hiding the count.
