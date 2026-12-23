# Round 70 research — reward code on claim and video titles

Date: 2026-12-23

## Sources

1. nyxxbit/discord-quest-completer (Orion) issues #113 to #118.
   - #118 (2026-12-22): console game quests. A console quest needs a linked
     console account that is online and playing the game.
   - #116 and #117 (2026-12-19): on a Nitro account Discord's own cards show
     the 1.2x Orb amount, while the picker showed the base amount. The fix
     reads Discord's own premium check and refreshes the reward line.
   - #115 (2026-12-15): Discord Terms of Service and Privacy Policy update.
   - #113 (2026-12-09): quests not detected on web or Vesktop, because game
     and stream quests cannot run there and were hidden without a word.
   - #109 and #110 (2026-11-28): a quest accepted during a run sat idle until
     the running batch settled; each lane now scans while workers run.
   https://github.com/nyxxbit/discord-quest-completer/issues
2. Herzchens/QuestUI issues #30, #31, #40 and #41.
   - #31 (2026-10-30): Discord refactored the native claim action into a
     per-quest de-duplication wrapper; QuestUI now resolves the public export
     and keeps the wrapper. The REST `POST /quests/{id}/claim-reward` path is
     unchanged.
   - #41 (2026-12-13): QuestUI v1.6.1 restores Quest Home integration after
     Discord's native layout change, fixes theme isolation and adds
     notification preferences.
   https://github.com/Herzchens/QuestUI/issues
3. Discord press release, "Discord Introduces Multi-Quests" (2026-12-09).
   Multi-Quests is a campaign format that groups several quests on the Quest
   Home page with a progress tracker and a bonus reward for the full set. The
   first campaign ran with The Game Awards on 2026-12-10 for 48 hours.
   https://discord.com/press-releases/discord-introduces-multi-quests-a-new-advertising-format
4. Public quest dataset scan, `GET https://api.discordquest.com/api/quests`
   (read-only, no login), scanned on 2026-12-23: 1,423 quests.
   - Quest keys: `traffic_metadata_raw` on 439, `ad_context` on 356,
     `traffic_metadata_sealed` on 69, `provenance_metadata_sealed` on 6.
   - Config keys: `video_metadata` on 191, `experiments` on 60, and a legacy
     2024 shape on 2 quests (`quest_id`, `application_id`, `application_name`,
     `get_game_link`, `reward_code_platforms`, `reward_code_expires_at`,
     `in_game_quest_config`, `variants`, `supplementary_application_ids`,
     `stream_duration_requirement_minutes`). One quest has
     `cosponsor_metadata`.
   - Task keys: `WATCH_VIDEO_ON_MOBILE` 675, `WATCH_VIDEO` 642,
     `PLAY_ON_DESKTOP` 423, `PLAY_ON_PLAYSTATION` 231, `PLAY_ON_XBOX` 154,
     `ACHIEVEMENT_IN_ACTIVITY` 124, `PLAY_ACTIVITY` 4, `STREAM_ON_DESKTOP` 1,
     `ACHIEVEMENT_IN_GAME` 1. No `PLAY_ON_MOBILE`.
   - Join operator: `or` 1,345, `and` 1 (a single `STREAM_ON_DESKTOP` task),
     none 77.
   - No Multi-Quests campaign or bonus field appears in the public dataset
     yet.
   https://discordquest.com/document/
5. Discord Userdoccers, "Quests". `POST /quests/{id}/enroll` and
   `POST /quests/{id}/claim-reward` take `location`, `metadata_sealed` and
   `traffic_metadata_sealed` (claim also takes `platform`). The claim response
   has `claimed_at`, `entitlements` and `errors`. `GET /quests/{id}/reward-code`
   returns the claimed code. `POST /quests/{id}/console/start` starts a
   console quest and answers error hints such as "Xbox account ... seems to be
   offline"; it needs a linked console that is online and playing the game.
   `video_metadata.messages.video_title` names the video of a video quest, and
   task messages can carry `video_title` too.
   https://docs.discord.food/resources/quests
6. awadul/discordquestmanager `api/questApi.ts`. The claim response can carry
   `code`, `claim_code` or `redemption_code` beside the documented fields, and
   the tool saves that code right after the claim.
   https://github.com/awadul/discordquestmanager/blob/main/api/questApi.ts
7. Discord Support, "Discord Quests FAQ". The daily cap of three quests per
   day applies only to ages 13 to 17. Nitro subscribers get 1.2x Orbs on Orb
   quests.
   https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ

## What 4.40.0 changes

- **Reward code on claim**: `claimCode` reads `code`, `claim_code`,
  `redemption_code`, `reward_code` or `rewardCode` from a claim reply or a
  reward-code reply. `afterClaimCode` stores a code from the claim reply, logs
  `reward code for <name>: <code>` and copies it to the clipboard. When the
  claim reply has no code and the quest pays a reward code, the panel calls
  `fetchRewardCode(quest, true)` right away. `fetchRewardCode` takes a force
  flag so the auto fetch works before the local quest row shows `claimedAt`.
- **Video title in details**: `taskOf` reads `task.messages.video_title` and
  `config.video_metadata.messages.video_title` (or `videoMetadata`) as the
  title fallback, so details name the video to watch.
- **History sync button**: the claim history dialog has a `sync` button.
  `syncHistory` reads `GET /quests/@me/claimed` through `syncClaimed`, repaints
  the dialog and logs `history is up to date · N claimed on Discord` or
  `no claimed quests on Discord` when nothing new arrives. With no client API
  it logs `history sync needs the client API · open the Quests page and retry`.

## What 4.40.0 does not do

- No `executable_fingerprint` forging and no activity OAuth path.
- No captcha bypass: a refused claim still asks the user to press CLAIM on
  the card.
- No `STREAM_ON_DESKTOP` auto finish: it still needs a real Go Live with a
  friend.
- No console quest auto finish: `POST /quests/{id}/console/start` needs a
  linked console that is online and playing the game.
- No Multi-Quests campaign fields: the public dataset has no campaign or
  bonus-reward field yet.
- No Nitro premium total: the panel shows both the base and the Nitro amount
  on each card, and keeps the base amount for sorting, filters and the goal.
