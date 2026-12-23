# Round 71 research — Vencord fallback, claim captcha and game stall watchdog

Date: 2026-12-23

## Sources

1. nyxxbit/discord-quest-completer (Orion) issues #113 to #118 and README
   v4.11.7.
   - #118 (2026-12-22): console game quests need a linked console account
     that is online and playing the game.
   - #117 (2026-12-19): premium Orb display and unsupported quest notices.
   - #116 (2026-12-19): Nitro 1.2x Orb bonus display on the picker.
   - #115 (2026-12-15): Discord Terms of Service and Privacy Policy update.
   - #114 (2026-12-10): Discord Phoenix (Rust client, GPUI) is in Nitro Early
     Access. Phoenix has no Electron, no JavaScript webpack bundle and no
     React tree, so Vencord plugins and userscripts have nothing to hook into.
     On Linux the 1.0.174 stable package is a small native launcher that
     downloads the app at runtime instead of shipping `resources/app.asar`.
   - #113 (2026-12-09): web and Vesktop hide game and stream quests because
     those clients cannot run them.
   - README task table: `WATCH_VIDEO` and `WATCH_VIDEO_ON_MOBILE` both post
     video progress timestamps; `STREAM_ON_DESKTOP` does not work; a quest
     that offers stream beside a working task is driven through the working
     task; `ACHIEVEMENT_IN_GAME` is not possible; `ACHIEVEMENT_IN_ACTIVITY`
     uses the OAuth path.
   - README compatibility: a Stable build changed the webpack runtime so
     `webpackChunkdiscord_app.push` stopped exposing the live module cache
     after boot. With Vencord installed the userscript uses Vencord's Webpack
     API instead.
   - README failure table: 90 s with no game heartbeat aborts the task with a
     reason; 5 consecutive failed beats abort; 25 minutes on one task is a
     hard stop; a claim captcha shows a CLAIM button.
   https://github.com/nyxxbit/discord-quest-completer/issues
   https://github.com/nyxxbit/discord-quest-completer
2. Orion `index.js` (userscript).
   - Vencord path: `window.Vencord.Webpack` exposes `findStore`,
     `findByProps`, `Common.FluxDispatcher`, `Common.RestAPI`, `cache` and
     `wreq.c` (the raw webpack module cache).
   - Native path: Discord ships a small Sentry runtime beside the real one,
     so the scan picks the require with the largest `c` cache.
   - Claim captcha: `e.body.captcha_key || e.body.captcha_sitekey` means a
     captcha is required; the claim is not retried and the user claims in
     Discord's own UI.
   - `HIDE_ACTIVITY`: flips Discord's protobuf `status.showCurrentGame` off
     while a fake game is up and restores it after. Not done this round.
   https://github.com/nyxxbit/discord-quest-completer/blob/main/index.js
3. Discord Userdoccers, "CAPTCHA Handling". A challenged request returns
   HTTP 400 with `captcha_key` (array) and `captcha_sitekey` (hCaptcha) or
   the reCAPTCHA fields. Clients should check for status 400 and the presence
   of `captcha_key`, not the text inside the array.
   https://docs.discord.foundation/topics/captcha-handling
4. Discord Userdoccers, "Quests". Heartbeated quest tasks may only be
   completed from desktop clients: a request without Electron in the
   user-agent fails with 401. `WATCH_VIDEO_ON_MOBILE` is a mobile video task
   in the docs, but Orion drives it with the same video progress posts and
   the public dataset lists it beside `WATCH_VIDEO` on 524 quests. The reward
   code object has `quest_id`, `code`, `platform`, `user_id`, `claimed_at`
   and `tier`.
   https://docs.discord.food/resources/quests
5. Discord blog, "Discord Update: December 22, 2026". Phoenix is a rewritten
   desktop client with up to 90% faster bootup; Nitro members can test it in
   Settings > Phoenix, and everyone gets it after testing.
   https://discord.com/blog/discord-update-december-22-2026
6. Sunbird (Phoenix plugin system) and the "Complete Recent Discord Quest -
   Phoenix" gist. Phoenix has no DevTools, webpack or FluxDispatcher; a
   Phoenix plugin uses the `phoenix.*` API and calls the quest REST endpoints
   directly, one quest at a time. Known limits: activity quests untested, no
   stream quests, no automatic claiming (the user solves the captcha).
   https://github.com/sunbird-tools/sunbird
   https://gist.github.com/DahriNawfel/73823e6d5a9fa7431378ca30676c8be8
7. Herzchens/QuestUI issue #42 (2026-12-23): QuestUI v1.6.2 adds BetterDiscord
   PTB support, a Christmas theme, Ultra graphics and runtime reliability
   fixes. Nothing new for the REST quest flow.
   https://github.com/Herzchens/QuestUI/issues/42
8. Public quest dataset scan, `GET https://api.discordquest.com/api/quests`
   (read-only, no login), scanned on 2026-12-23: 1,423 quests, 73 active.
   - Active task keys: `WATCH_VIDEO` 35, `WATCH_VIDEO_ON_MOBILE` 40,
     `ACHIEVEMENT_IN_ACTIVITY` 9, `PLAY_ON_DESKTOP` 23, `PLAY_ON_XBOX` 8,
     `PLAY_ON_PLAYSTATION` 10, `STREAM_ON_DESKTOP` 1.
   - 49 of the 73 active quests have a `quest_name` that differs from
     `game_title`. Many video and movie quests carry `application.name`
     "Discord", and some carry a test app name such as `[Prod] Full-moon`,
     while `config.messages.game_title` holds the real game or film line.
   - 524 quests carry both `WATCH_VIDEO` and `WATCH_VIDEO_ON_MOBILE`; the
     desktop key is listed first in every one. 151 quests carry only
     `WATCH_VIDEO_ON_MOBILE`.
   - Reward types: 4 (Orbs) 1,054, 3 236, 1 121, 5 14, 2 1. No Multi-Quests
     campaign or bonus field appears in the public dataset yet.
   https://discordquest.com/document/
9. Reddit r/DiscordQuests megathread on Quest Access Suspensions and the
   false-flag wave. Users report 15-day quest access suspensions and warning
   messages after unusual quest activity. No new API field is named; the
   existing `quest_access_suspended_until` and `is_quest_access_suspended`
   fields still carry the state. The panel keeps its paced joins and claims
   and stops at once when a suspension is set.
   https://www.reddit.com/r/DiscordQuests/comments/1vzo77m/megathread_discord_quest_access_suspensions_false/
10. Discord Support, "Discord Quests FAQ". The daily cap of three quests per
    day applies only to ages 13 to 17. Nitro subscribers get 1.2x Orbs. Video
    quests pause when the window changes. Linked-game actions can take up to
    36 hours to credit.
    https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ

## What 4.41.0 changes

- **Largest webpack runtime and Vencord fallback**: `allModules` collects
  every runtime passed to the webpack push callback and picks the one with
  the largest module cache, so a small Sentry runtime beside the real one
  cannot hide the stores. When `webpackChunkdiscord_app` is missing or empty,
  it reads `window.Vencord.Webpack.cache` or `wreq.c`. `moduleSource` records
  `native`, `vencord` or `none`.
- **Diagnose and Phoenix hint**: `diagnose` logs `diagnose: modules native`,
  `vencord` or `none`. With no quest store and no modules it logs `diagnose:
  no quest store · Discord Phoenix has no webpack · use the Electron client
  or the web userscript`. The Start path adds the same hint when modules are
  not found.
- **Claim captcha**: a claim error with `captcha_key` or `captcha_sitekey` is
  not retried. The panel logs `claim needs the captcha for <name> · claim it
  in the Discord Quests tab`, saves the claim as failed and keeps the `CLAIM`
  pill.
- **Game stall watchdog**: `gameStall` records the progress value and time
  when a stand-in starts. On each pump, progress resets the clock; 3 minutes
  with no progress and the quest below its target blocks the quest, closes
  its stand-in and logs `no progress from Discord for <name> · game closed`.
  A shared stand-in stays while another quest on the same game still wants
  it. A skipped quest pill tooltip says `This quest is skipped for now`.
- **Game title in details**: details show `game <game_title>` from
  `config.messages.game_title` (or `gameTitle`) when it adds something. A
  video quest with app `Discord` shows the game name instead of `app Discord`,
  a test app name like `[Prod] Full-moon` is hidden, and a game title that
  matches the app or quest name is not repeated.

## What 4.41.0 does not do

- No captcha bypass: a captcha claim asks the user to claim in Discord's own
  Quests tab.
- No Phoenix plugin: Phoenix has no webpack, so a Sunbird plugin would be a
  separate project. The panel now names Phoenix when modules are missing.
- No `HIDE_ACTIVITY`: flipping Discord's protobuf `status.showCurrentGame`
  is version-specific and can leave the setting off if Discord is force-killed
  mid-run.
- No `executable_fingerprint` forging and no activity OAuth path.
- No `STREAM_ON_DESKTOP` auto finish: it still needs a real Go Live with a
  friend.
- No console quest auto finish: `POST /quests/{id}/console/start` needs a
  linked console that is online and playing the game.
- No Multi-Quests campaign fields: the public dataset has no campaign or
  bonus-reward field yet.
- No Nitro premium total: the panel shows both the base and the Nitro amount
  on each card, and keeps the base amount for sorting, filters and the goal.
