# Round 68 research — real game data and reward codes

Date: 2026-12-23

## Sources

1. cmxau/discord-quest-completer, `docs/how-it-works.md`. Discord keeps a
   public detectable apps list (`https://discord.com/api/applications/detectable`,
   about 24,000 entries) with app id, name and executables such as
   `win64/cs2.exe`. Discord matches running process paths against those
   entries. Most newer entries have empty executables and pair with a store
   install (Steam, Xbox or Epic through `third_party_skus`). A dummy exe next
   to the Steam `appmanifest` works; custom or renamed exes are caught.
   https://github.com/cmxau/discord-quest-completer/blob/main/docs/how-it-works.md
2. nyxxbit/discord-quest-completer (Orion), `tasks.ts` and `questConfig.ts`.
   `fetchGameData(appId, appName)` calls
   `GET /applications/public?application_ids=<appId>` through the client REST
   API and reads `name`, `icon` and `executables`. `pickExecutable` ranks
   `win32` entries: skip test builds and launchers, prefer a bare exe, keep a
   rooted path from doubling, and fall back to
   `cleanName.replace(/\s+/g, '') + '.exe'`. It builds `exeName`, `relPath`,
   `exePath: 'c:/program files/' + relPath.toLowerCase()` and
   `cmdLine: 'C:\\Program Files\\' + relPath.replace(/\//g, '\\')`. The
   enroll body is `{ platform: 0, location: 11, is_targeted: false,
   metadata_sealed: null, traffic_metadata_sealed: sealedFor(questId) }`.
   Orion says `STREAM_ON_DESKTOP` cannot finish without a real Go Live with
   someone else, and issue #59 says not to forge `executable_fingerprint`.
   https://github.com/nyxxbit/discord-quest-completer
3. Reddit r/DiscordQuests megathread on quest access suspensions (read from
   search snippets; Reddit JSON and RSS return 403 from this network).
   Reports "Inauthentic Quest Completion" suspensions and account standing
   violations for 10 to 15 days. Renamed executables and custom paths were
   caught. Finishing a game at exactly the quest duration and closing it at
   once is part of what gets flagged. Other threads show users making a fake
   `Goals.exe` in the game folder, and a Helldivers 2 quest stuck at 0 %
   without the Steam manifest.
   https://www.reddit.com/r/DiscordQuests/comments/1vzo77m/megathread_discord_quest_access_suspensions_false/
4. Discord Userdoccers, "Quests". `GET /quests/{id}/reward-code` returns
   `{ quest_id, code, platform, user_id, claimed_at, tier }`.
   `GET /quests/@me/claimed` lists claimed quests. `GET /quests/@me` returns
   `quests`, `excluded_quests` and `quest_enrollment_blocked_until`.
   `POST /quests/{id}/console/start` exists. Heartbeat JSON params include
   `stream_key`, `application_id`, `terminal`, `executable_path` and
   `executable_fingerprint`.
   https://docs.discord.food/resources/quests
5. Herzchens/QuestUI. Shows base and boosted Orb amounts (`orbQuantity`,
   `premiumOrbQuantity`), a Nitro or Xbox Game Pass badge (both 1.2x), and a
   "View Code" button that uses Discord's native lazy modal opener
   (`QUESTS_FETCH_REWARD_CODE_BEGIN/SUCCESS/FAILURE`). Claim location 25 is
   for a reward code and 11 for quest home desktop. It checks
   `rewardsConfig` for a reward with `type === 1` and sums base and boosted
   Orbs.
   https://github.com/Herzchens/QuestUI
6. Discord Support, "Discord Quests FAQ". The daily cap of three quests per
   day applies only to ages 13 to 17, with a 24 hour countdown from the
   third quest. Adults have no daily cap.
   https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
7. Other quest tools: KashikoKanda/discord-quest-auto (real pacing of 1.5 to
   3 seconds per request, one quest at a time), Alkhazalih/QuestSpoofer
   (supports `WATCH_VIDEO`, `WATCH_VIDEO_ON_MOBILE`, `PLAY_ON_DESKTOP`,
   `STREAM_ON_DESKTOP`, `PLAY_ACTIVITY`), nicola02nb/completeDiscordQuest,
   alifsuryadi, Masterain98 `cdp_quest.rs`, Regal76 and the awxk gist. Many
   of them read `/applications/public?application_ids=<id>` for the real exe
   name.
   https://github.com/KashikoKanda/discord-quest-auto
   https://github.com/Alkhazalih/QuestSpoofer
8. Public quest dataset scan, `GET https://api.discordquest.com/api/quests`
   (read-only, no login), scanned on 2026-12-22: 1,419 quests.
   - 467 game quests across 150 unique apps (about 3 quests per app).
   - 390 quests carry `premium_orb_quantity`, always 1.20x the base.
   - 369 quests have no Orbs: 236 collectibles, 121 reward codes, 14 Nitro
     trials and 1 in-game item.
   - 1,407 quests have `rewards_expire_at`, usually 30 days after the end.
   - 671 quests offer `WATCH_VIDEO_ON_MOBILE`; 779 have two tasks, mostly
     `WATCH_VIDEO` plus `WATCH_VIDEO_ON_MOBILE` with `or`. Three use `and`
     and each has one task.
   - 7 quests use `STREAM_ON_DESKTOP`, 124 use `ACHIEVEMENT_IN_ACTIVITY`,
     1 uses `ACHIEVEMENT_IN_GAME` with `account_link_instructions`, 2 use
     tiered reward codes, and 1 uses an unknown key `win` with
     `event_name`, `title` and `description`.
   - No quest uses `PLAY_ON_MOBILE` yet.
   https://discordquest.com/document/
9. hackermondev gist. Lists `QUESTS_CREATIVES_CLAIM_REWARD` at
   `/quests/creatives/[arg]/claim-reward` and the heartbeat JSON params. No
   payloads for the creatives route were found.
   https://gist.github.com/hackermondev/5c928ca12b4f4e6320100b11f798c23b

## What 4.38.0 changes

- **Real game data**: `loadGameData` reads
  `GET /applications/public?application_ids=<id>` through the client REST
  API. `pickExecutable` ranks `win32` entries: skip test builds and
  launchers, prefer a bare exe, do not double a rooted folder, and fall back
  to the clean game name plus `.exe`. `gameDataFrom` builds the stand-in
  fields (`name`, `icon`, `exeName`, `exePath`, `cmdLine`, `executables`).
  `activateGame` starts the stand-in at once and applies the real data when
  the read lands. `runOnce` prefetches the game data before the game pump, so
  a prefetched game starts with the real data at once. With no client API or
  a failed read, the name-based fallback stays.
- **Reward codes**: a claimed reward-code quest (`rewardInfo(quest).type === 1`)
  gets a `code` chip on its card. A click calls `fetchRewardCode`, which
  reads `GET /quests/<id>/reward-code`, stores the code in `state.codes`,
  logs `reward code for <name>: <code>`, copies it to the clipboard and
  shows `code <value>` in details. A second click copies the code again with
  no new request. Missing API, empty code, failed read and unclaimed quests
  each log a clear line.
- **Sealed blob fix**: `sealedFor` reads `trafficMetadataSealed` and
  `traffic_metadata_sealed` from the quest row, then falls back to
  `questStore.getQuest(id)`. `questList` copies the snake_case blob to the
  camelCase field. The enroll body sends `traffic_metadata_sealed`.
- **Enrolment block from the API**: `apiQuestsState` calls `noteBlock` on the
  `GET /quests/@me` body and keeps `quest_enrollment_blocked_until`.
  `enrollBlockedUntil` takes the later future date of the store and the API.
  The setup check and the run use it.
- **Shared game stand-in**: `pumpGames` counts distinct apps, not quests. A
  second quest on the same app joins the live stand-in without taking a lane
  slot. The lane shows `Game 1/1 · 2 quests` when a game has more than one
  active quest. `releaseGame` keeps the stand-in while any quest still wants
  it and removes it once when the last one leaves.

## What 4.38.0 does not do

- No `executable_fingerprint` forging and no activity OAuth path.
- No captcha bypass: a refused claim still asks the user to press CLAIM on
  the card.
- No `STREAM_ON_DESKTOP` auto finish: it still needs a real Go Live with a
  friend.
- No `QUESTS_CREATIVES_CLAIM_REWARD` call: no payload shape is known.
- No daily cap change: the panel note still explains the ages 13 to 17 cap.
