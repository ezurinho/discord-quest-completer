# Round 66 research — suspension stop, game tail and accepted flag

Date: 2026-12-22

## Sources

1. Discord Support, "Discord Quests FAQ". Lists the quest types (play a game,
   stream a game, in-game action, watch a video), the mobile beta and the
   daily cap: ages 13 to 17 can complete three quests per day.
   https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
2. Discord Userdoccers, "Quests". Documents the quest object, the task config
   and the task types: `STREAM_ON_DESKTOP`, `PLAY_ON_DESKTOP`,
   `PLAY_ON_DESKTOP_V2`, `PLAY_ON_XBOX`, `PLAY_ON_PLAYSTATION`, `WATCH_VIDEO`,
   `WATCH_VIDEO_ON_MOBILE`, `PLAY_ACTIVITY`, `ACHIEVEMENT_IN_GAME` and
   `ACHIEVEMENT_IN_ACTIVITY`.
   https://docs.discord.foundation/resources/quests
3. nyxxbit/discord-quest-completer (Orion) README. Says Discord has enforced
   against quest automation since April 2026. One detailed report was a 14 day
   quest restriction after four to five weeks of use. A datamine account
   reported an Account Standing violation. The megathread says 10 to 15 days.
   The README says a suspension locks the quest surface for every task type,
   video included, and that Orion stops when it reads
   `questAccessSuspendedUntil`. It also says the heartbeat carries an
   `executable_fingerprint` field that a spoofed game cannot produce, and that
   sending nothing is safer than sending a fake value.
   https://github.com/nyxxbit/discord-quest-completer
4. nyxxbit/discord-quest-completer issue #59. A test on canary 1.0.1120 found
   `QuestStore.isProgressingOnDesktop(questId)`: it flips true the moment
   Discord accepts the injected process and false when the process goes away.
   The same store has `getStreamHeartbeatFailure` and
   `questEnrollmentBlockedUntil`.
   https://github.com/nyxxbit/discord-quest-completer/issues/59
5. nyxxbit/discord-quest-completer changelog v4.11.4. A finished game quest
   used to close on the exact second it finished, so every spoofed session was
   exactly as long as the quest target. It now holds the process for a random
   tail: 40% to 100% of two minutes by default. Discord ends its own quest
   heartbeat when it sees `completedAt`, so the tail only extends the
   "Playing" presence. Stop releases the process at once.
   https://github.com/nyxxbit/discord-quest-completer/releases
6. dvapu/discord-quest-phantom README. Its account gate awareness stops all
   quest traffic on `quest_access_suspended_until` and skips auto-enrolment on
   `quest_enrollment_blocked_until`. It also has a presence guard and jittered
   pacing.
   https://github.com/dvapu/discord-quest-phantom
7. r/DiscordQuests suspension megathread (late August 2026). A wave of Quest
   Access suspensions with the violation string "Inauthentic Quest
   Completion". Reddit blocks direct fetch, so the facts here come from the
   Orion README summary.
   https://www.reddit.com/r/DiscordQuests/comments/1vzo77m/megathread_discord_quest_access_suspensions_false/

## Competitors and gap

- Orion stops when `questAccessSuspendedUntil` is set, holds a finished game
  process for a random tail, and plans to read `isProgressingOnDesktop`.
- Discord Quest Phantom stops all quest traffic on the suspension field.
- This repo checked the suspension only at Start. A run that was already live
  kept sending video ticks, activity heartbeats and game events after Discord
  flagged the account. It also released a finished game stand-in on the next
  pump, which can be the exact second the quest completes. And it did not read
  `isProgressingOnDesktop`, so a game the client refused looked the same as a
  game that was still starting.

## What shipped

1. **Suspension stop mid-run** (shipped). `suspendedStop(mods)` reads
   `suspendedUntil(store)`, logs the date and calls `stop()`. It runs in the
   pulse, the video loop, the activity beat loop, the game pump and `enroll`.
   The existing Start check stays. A suspended account sends no further
   request.
2. **Game session tail** (shipped). `gameTailMs()` returns 48 to 120 seconds
   (40% to 100% of two minutes). When a game quest completes, `pumpGames()`
   starts the tail once, logs `done · keeping the game open for Ns`, and keeps
   the stand-in alive until the tail ends. Then it logs `game closed` and
   releases the process. Stop clears the tail and releases at once. A paused,
   hidden or unticked quest gets no tail.
3. **Accepted flag** (shipped). `desktopAccepted(mods, id)` calls
   `QuestStore.isProgressingOnDesktop(id)` when the method exists and returns
   `null` when it does not or throws. The game lane label adds
   ` · 1/1 accepted` (or `0/1 accepted`) and the screen reader label says
   `1 of 1 accepted by Discord`. `Info` logs
   `diagnose: game <id> accepted: yes` or `no`. The log also says
   `game started: <name>` when a stand-in starts.

## Verification

- `tools/round435.test.js` drives the real panel harness: the tail range and
  clamps, `desktopAccepted` for true, false, missing and throwing stores,
  `suspendedStop` for a future date, a past date and the boolean flag, a
  suspended activity beat that sends no request, a suspended game pump that
  announces no game, the tail hold and release, Stop during a tail, pause
  without a tail, the lane label and `Info` output, and source pins.
- `npm run check` runs the full unit, smoke and browser suite.

## Limits

- No live Discord test. The suspension fields and `isProgressingOnDesktop`
  come from the client store; a build without them shows no accepted count
  and the suspension check falls back to the fields that exist.
- The tail holds a game lane slot for up to two minutes. With the default
  limit of one game, the next game quest waits for the tail to end.
- The panel does not forge `executable_fingerprint` and does not run an OAuth
  grant to fake an achievement in an activity. Both are louder than doing
  nothing.
