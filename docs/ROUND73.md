# Round 73 research — live progress replies, task keys, account switch and reward dates

Date: 2026-12-23

## Sources

1. nyxxbit/discord-quest-completer (Orion) issues, README v4.11.7 and code.
   - No new issues since #118 (2026-12-22); latest commits on 2026-12-09.
   - `tasks.ts` `readProgress` reads quest status progress as a `Map` or a
     plain object: `p instanceof Map ? p.get(key) : p?.[key]`. Discord hands a
     `Map` on some builds, and a plain `progress[key]` read returned zero.
   - Orion's `write` path is fail closed and `v4.11.3` fixed the Orb balance
     guard: `VirtualCurrencyStore` clears its balance on `LOGIN_SUCCESS` and
     not on other events, so on an account switch the store can still carry
     the old account's number.
   - `v4.11.5` added an Orb quests only setting. Our panel already has a
     `reward orbs` filter and an Orbs floor, so this stayed a display filter
     and did not change the run selection.
   - `v4.11.4` fixed nested game exe paths; our `pickExecutable` already picks
     the last path part and avoids doubled root folders.
   https://github.com/nyxxbit/discord-quest-completer
   https://github.com/nyxxbit/discord-quest-completer/blob/main/tasks.ts
2. Discord Userdoccers, `quests.mdx` (same file as round 9, 1,239 lines).
   - `POST /quests/{quest.id}/video-progress` returns a Quest User Status
     object on success. `POST /quests/{quest.id}/heartbeat` does too.
     The script used to ignore the video reply and wait for the next pulse or
     gateway event.
   - Quest User Status has `orb_quantity_claimed` (nullable integer). The
     claimed quest endpoint returns the claimed reward list and the user
     status. History sync used the base reward value and missed the claimed
     amount.
   - Quest Task Config has `join_operator` (`and` or `or`) and a task map.
     Quest Task keys include `WATCH_VIDEO`, `WATCH_VIDEO_ON_MOBILE`,
     `PLAY_ON_DESKTOP`, `PLAY_ON_XBOX`, `PLAY_ON_PLAYSTATION`,
     `PLAY_ON_MOBILE`, `PLAY_ACTIVITY`, `STREAM_ON_DESKTOP`,
     `ACHIEVEMENT_IN_ACTIVITY` and `ACHIEVEMENT_IN_GAME`.
   - Reward objects can carry `expires_at` and `expiration_mode`; legacy quest
     configs can carry `reward_code_expires_at` and `reward_code_platforms`.
     The panel showed `claim by` from `rewards_expire_at` but not these dates.
   - New decision and ad fields (`placement`, `ad_identifiers`, `campaign_id`,
     `ad_id`, `creative_type`, `is_targeted`, `ad_content_id`) are only on the
     ad decision endpoints, not on the quest payload in `GET /quests/@me`.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
3. Public quest dataset scan (2026-12-23, 1,421 quests, read-only GET).
   - Same 1,421 quest ids as round 9; no new, gone or duplicate rows.
   - 781 quests have more than one task key, and every one is an `or` pair.
     Key pairs: video desktop + mobile (522), desktop game + console (163 + 86
     + 8), desktop game + stream (1), and Xbox + PlayStation (1).
   - One quest (`1245082221874774016`, Console Gaming) has only
     `PLAY_ON_XBOX` and `PLAY_ON_PLAYSTATION`. The old play picker matched the
     second console key as a desktop play task, so the quest was treated as a
     game instead of a console quest. The picker now skips every console and
     mobile key.
   - Video pair rows always put `WATCH_VIDEO` before `WATCH_VIDEO_ON_MOBILE`
     today, but the picker now names the desktop key on purpose so key order
     cannot change the run.
   - 233 quests carry a reward `expires_at`; 2 legacy quests carry
     `reward_code_expires_at`; 7 carry `STREAM_ON_DESKTOP`; 124 carry
     `ACHIEVEMENT_IN_ACTIVITY`; 1 carries the unknown `win` key with a title
     and a description (already manual, credited by the app).
   - No campaign, multi-quest, shelf or bonus reward keys appear anywhere in
     the dataset.
   https://api.discordquest.com/api/quests
4. Other quest tools and 2026-12-23 GitHub checks.
   - mitsuki31/QuestFlow PR #10 hardens the engine: required errors on failed
     steps, per-quest heartbeat spacing with a timeout, bounded stall
     detection, malformed store tolerance and a longer account lookup window.
     Our queue is already one request at a time with a 12 s deadline, and the
     video and activity lanes already stop after 4 idle ticks.
     https://github.com/mitsuki31/QuestFlow/pull/10
   - Herzchens/QuestUI PR #42 adds BetterDiscord support, a Christmas theme
     and theme work. It is a Vencord plugin with painting code, so none of it
     fits this plain panel.
     https://github.com/Herzchens/QuestUI/pull/42
   - 2geeky/phoenix-quest-completer PR #11 makes quest writes fail closed,
     shares a cooldown after 429 and resets queue counters on a new run.
     https://github.com/2geeky/phoenix-quest-completer/pull/11
   - lightopx/light is a Tauri desktop helper with token auto-detect, CDP
     connection, multi-account and stream spoofing. This script has no token
     login and does not spoof streams.
     https://github.com/lightopx/light
   - aminaraaozora/discord-quests-notifier merges a public quest dump to show
     region-locked quests and posts webhook alerts. elowency/voltrix-orbs-radar
     reads the same public catalog. This panel only reads the signed-in
     account and does not call third-party catalog APIs.
     https://github.com/aminaraaozora/discord-quests-notifier
     https://github.com/elowency/voltrix-orbs-radar
   - SimplyMar/Playmark 1.6 ships a 25,804 entry detectable app catalog and
     local companion files. Our game lane already reads the real app data
     from Discord's public application endpoint.
     https://github.com/SimplyMar/Playmark
   - Hirato100/discord-quest-manager is still a stub; dicyp-eng and
     phiphi171004 use external fake game files, proxy pools and captcha
     solver keys. None of those paths are used here.
5. Multi-Quests and Video Quests checks.
   - Discord Multi-Quests press release (2026-12-09) describes a 48 hour TGA
     shelf and a bonus reward for finishing the full set. No public quest,
     task or user status field for a campaign, shelf or bonus reward exists in
     the docs or the 1,421 quest dataset, so no campaign UI was invented.
     https://discord.com/press-releases/discord-introduces-multi-quests-a-new-advertising-format
   - Discord Video Quests press release (2026-09-29) maps to the existing
     `WATCH_VIDEO_ON_MOBILE` task, which the video lane already supports.
     Desktop and mobile video quests share the same progress endpoint.
     https://discord.com/press-releases/discord-opens-advertising-to-brands-of-all-sizes-with-ads-manager-and-video-quests
   - Discord Quests FAQ and Activity Sharing FAQ: no new task type. The
     activity status toggle still lives in Settings > Activity Privacy.
     https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
     https://support.discord.com/hc/en-us/articles/7931156448919-Activity-Sharing-on-Discord-FAQ
   - Discord patch notes December 14 2026 and update December 22 2026: no
     quest changes; Phoenix is in Nitro Early Access.
     https://discord.com/blog/discord-patch-notes-december-14-2026
     https://discord.com/blog/discord-update-december-22-2026

## What shipped in 4.43.0

- A quest progress map can be a `Map` or a plain object. `progressEntry` reads
  both, so the card, percent, ETA, filters and video clock see the real
  progress on every build. `setQuestValue` writes to either shape when an
  activity heartbeat returns a new value.
- `POST /quests/<id>/video-progress` returns a quest user status. The video
  tick now merges that reply into the quest (direct or wrapped in
  `quest_user_status`), so the progress bar, meta text, ETA, percent and
  stall check move at once instead of waiting for the next pulse. A reply
  without a status keeps the old behavior.
- A quest that offers both `PLAY_ON_XBOX` and `PLAY_ON_PLAYSTATION` is a
  console quest, not a desktop game. Its checkbox stays disabled and the pill
  tooltip and task note say `Needs a linked Xbox or PlayStation` /
  `link your Xbox or PlayStation account`. A single console key keeps the
  old Xbox or PlayStation wording.
- When a quest offers desktop and mobile video tasks, the desktop
  `WATCH_VIDEO` key wins even if the task map puts the mobile key first.
- The render signature now includes the task name and title, join date,
  start date, claim-by date and end time text. A renamed quest, a new join,
  a new start date, a new claim-by date or a ticking end time repaints the
  card on the next render.
- `GET /quests/@me/claimed` history sync uses `orb_quantity_claimed` when
  Discord sends it, and the reward amount when the field is missing. A Nitro
  quest now lands in history, today Orbs, streak and the session summary with
  the real claimed amount.
- An account switch clears the old account's cached balance, reward codes,
  ready alert state, expiring alert state, session line and balance
  ownership. While the currency store may still hold the old account's
  number, the footer shows `balance —` and a manual refresh reads
  `/users/@me/virtual-currency/balance` for the new account. A store value
  that matches the fresh read is trusted again.
- Details show `reward expires <date>` from the earliest reward `expires_at`
  (camel or snake case) and `code expires <date>` from
  `reward_code_expires_at` (camel or snake case) when they are present.
- The name filter also matches the reward name, so a search such as `goose`
  finds a quest that pays `Goose Thug`.
- Docs: `docs/ROUND73.md` (this file), `docs/VERIFY.md`, `docs/UI.md`,
  `README.md`, `CHANGELOG.md` and `docs/PANEL-MAP.md`.
- Tests: `tools/round442.test.js`, wired into `npm run check` and
  `npm run test:round442`; new invariants in `tools/check.js`.

## Safety notes

- No new network endpoints were added. The public quest dataset scan was a
  read-only GET for research only.
- No OAuth or achievement-in-activity bypass, no stream spoofing, no console
  spoofing, no captcha solver or bypass, no executable fingerprint and no
  token login.
- No third-party quest catalog API is called by the panel or userscript.
- No Multi-Quests campaign or shelf fields were invented: they are not in the
  public dataset or the Userdoccers docs.
- The paste build stays under the 1,300-line wall with at least 25 lines free.
