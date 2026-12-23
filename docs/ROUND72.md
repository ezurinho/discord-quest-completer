# Round 72 research — claim reply checks, join captcha, join-first game lane and hide activity

Date: 2026-12-23

## Sources

1. nyxxbit/discord-quest-completer (Orion) issues and README v4.11.7.
   - No new issues since #118 (2026-12-22); latest commit 2026-12-09.
   - `index.js` checks `claimRes?.body?.claimed_at` before it marks a reward
     claimed. A 2xx reply without `claimed_at` is logged as "wasn't confirmed"
     and the button goes back to a retry state. This round adds the same check
     plus the `errors` list from the documented reply.
   - `HIDE_ACTIVITY` flips Discord's protobuf `status.showCurrentGame` off
     while a fake game is up and restores it on shutdown. The adapter scans the
     module cache for an export with `updateAsync` and
     `ProtoClass.typeName` ending in `.PreloadedUserSettings` (or `type === 1`),
     a `BoolValue` proto with `typeName` containing `Bool`, and the
     `UserSettingsDelay.INFREQUENT_USER_ACTION` delay. The setting is read from
     `getCurrentValue()?.status?.showCurrentGame?.value`. When the setting is
     missing, `BoolValue.create({ value })` builds the field. Restore runs on
     cleanup and a `pagehide` listener tries one last write.
   https://github.com/nyxxbit/discord-quest-completer/issues
   https://github.com/nyxxbit/discord-quest-completer/blob/main/index.js
2. Discord Userdoccers, `quests.mdx` (last update 2026-07-17, unchanged since
   round 8).
   - `POST /quests/{quest.id}/claim-reward` returns `claimed_at`,
     `entitlement_expiration_metadata`, `entitlements` and `errors` (an array
     of JSON error objects). `claimed_at` is `?ISO8601 timestamp`, so null
     means the reward was not claimed. The example answer has `errors: []`.
   - `POST /quests/creatives/{ad_creative.id}/claim-reward` returns 204.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
3. Public quest dataset scan (2026-12-23, 1,421 quests).
   - Same quest ids as round 8 (1,423 rows before duplicate cleanup); no new
     campaign, bonus, collection, set, group or series keys. Multi-Quests
     campaign fields are still absent.
   - `config.messages` carries `quest_name`, `game_title`, `game_publisher`,
     `reward_name` and reward redemption text on every row. The name filter now
     matches `game_title`, `game_publisher` and the task title and description,
     and details show `by <publisher>` when it adds something.
4. Other quest tools and their READMEs (saved under `~/.capy/work/repos-442/`).
   - Plyxen/discord-quests (Sunbird plugin): auto-accept Orb quests, video
     steps about 9 s, heartbeat every 55 s, stream key and Discord Says OAuth
     for achievements. It reports Discord answers `POST /quests/{id}/claim-reward`
     with HTTP 400 or `Unknown Message` (code 10008) even on completed quests,
     so its auto-claim is off by default. It also notes a quest with
     `join_operator: and` needs all tasks, the board shows the task with the
     most credited progress, and a completed quest is Ready to claim until
     `rewards_expire_at`. The daily dataset has no multi-task `and` quests.
     https://github.com/Plyxen/discord-quests
   - mitsuki31/QuestFlow (browser extension): bounded concurrency of 3, paced
     video and heartbeat calls, `Retry-After` handling, floating panel with
     Active and History tabs, per-account history capped at 200. Requires the
     user to accept quests first.
     https://github.com/mitsuki31/QuestFlow
   - namakuhans/Discord-Quest-Extension: UA override, `Promise.allSettled`
     concurrency, `discordsays.com` launch and achievement requests, Android
     Lemur and Firefox Nightly notes.
     https://github.com/namakuhans/Discord-Quest-Extension
   - 2geeky/phoenix-quest-completer: Rust/WASM Sunbird plugin for the Phoenix
     client. Auto-enroll on by default; auto-start and auto-claim off by
     default. Desktop play, video, activity and activity achievement only.
     https://github.com/2geeky/phoenix-quest-completer
   - SimplyMar/Playmark: Windows companion that reads Discord's detectable
     applications catalog (`/applications/detectable`, 25,804 entries, 10,372
     Windows matches) and never sends Rich Presence.
     https://github.com/SimplyMar/Playmark
   - Hirato100/discord-quest-manager: stub without automation.
     https://github.com/Hirato100/discord-quest-manager
5. Web checks (2026-12-23).
   - Discord Quests FAQ and troubleshooting pages: a video stuck in the
     desktop app may work in the browser; restart and update first; linked
     game actions can take up to 36 h. No new quest type.
     https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
   - Activity Sharing FAQ: the "Display current activity as a status message"
     toggle lives in Settings > Activity Privacy. That is the setting the new
     hide activity toggle turns off while stand-ins run.
     https://support.discord.com/hc/en-us/articles/7931156448919-Activity-Sharing-on-Discord-FAQ
   - Discord Update December 22 2026: Phoenix is in Nitro Early Access under
     Settings > Phoenix.
     https://discord.com/blog/discord-update-december-22-2026
   - Firefox 161 claim captcha "Reward Error" (webcompat #242145): a browser
     bug on Discord's page, not in this script.
   - QuestUI: latest issue #42, v1.6.2 PR open; commit 2026-12-15 adapts its
     reporter instrumentation to Vencord webpack changes.
     https://github.com/Herzchens/QuestUI/issues

## What shipped in 4.42.0

- Claim replies are checked before a reward counts. A reply with `claimed_at`
  set counts, and a non-empty `errors` list is logged as
  `claim for <name> had a reward error: <message>`. A reply with
  `claimed_at: null` (or camelCase `claimedAt: null`) or with errors and no
  claim does not count: the panel retries once, then saves the claim as failed
  and keeps the `CLAIM` pill. A 2xx without those fields keeps the old empty
  reply behavior. A claim success or recovery copies `claimedAt` to the quest
  at once so the header count, the card pill and the history update without
  waiting for the next pulse.
- Discord's `Unknown Message` (code 10008) claim refusal now logs
  `press CLAIM on the card or claim it in Discord`. After any failed claim the
  panel reads the quest store once more: if the store already shows
  `claimedAt`, the claim counts as done instead of failed.
- A completed quest with no claim now shows the `CLAIM` pill (click claims),
  and a claimed quest never shows `CLAIM` even when the journal still held a
  failed entry. The render signature includes `claimedAt`, and a claimed quest
  clears a failed journal entry.
- A join that Discord answers with a captcha (`captcha_key` or
  `captcha_sitekey`) is named and not retried:
  `join needs the captcha for <name> · join it in the Discord Quests tab`.
  A good join marks the quest joined at once.
- The game lane waits for the join before it starts a stand-in. An unjoined
  game quest gets no fake process while the enroll request is in flight, and a
  captcha join no longer leaves a ghost stand-in that the stall watchdog marks
  UNAVAILABLE. After a good join the lane fills right away.
- Stop clears the stand-in table, so Start in the same page creates and
  announces the stand-in again. Before this fix the old object kept its live
  flag and the second run sent no `RUNNING_GAMES_CHANGE` add event.
- New opt-in `hide activity` toggle in the Advanced footer tools. It flips
  Discord's `status.showCurrentGame` off while a stand-in game is alive and
  puts it back when the last stand-in closes, on Stop, and on `pagehide`. A
  restore marker in localStorage lets the next load put the setting back after
  a crash or reload. If the client has no user settings module the feature
  skips with `hide activity needs the Discord desktop settings · skipped`.
  The toggle is saved as a global panel pref and travels with prefs export and
  import.
- The name filter also matches `game_title`, `gamePublisher`, `game_publisher`
  and the task title and description. Details show `by <game_publisher>` when
  the publisher adds something new next to the app, game title and quest name.

## Skipped on purpose

- No Multi-Quests campaign fields: the public dataset still has none.
- No Phoenix or Sunbird plugin: it is a separate Rust/WASM project, needs the
  Sunbird host and cannot be tested here.
- No achievement-in-activity OAuth, no stream or console auto finish, no
  captcha bypass: same safety rules as previous rounds.
- No auto-claim toggle: claim validation, the captcha line and the ready pill
  cover the failure cases while keeping auto-claim on by default.
