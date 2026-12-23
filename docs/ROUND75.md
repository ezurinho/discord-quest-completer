# Round 75 research — footer account gates, web parity and plan claim deadline

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256 as
   round 11).
   - `GET /quests/@me/claimed` returns claimed quests. Round 11 added the web
     read for the history dialog only.
   - `GET /quests/{quest.id}/reward-code` returns the reward code for a
     claimed quest. The web userscript has no client API module, so the `code`
     button and the claim reply code fetch did nothing there.
   - `GET /applications/public?application_ids={id}` returns public
     application data. The web userscript had no client API module, so game
     data never loaded and game quests showed no real name or exe.
   - Quest objects carry `rewards_expire_at`. The card meta line shows the
     claim deadline, but the copied plan did not.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, same size as round 11, no new fields.
   - Task keys: `WATCH_VIDEO_ON_MOBILE` 673, `WATCH_VIDEO` 658,
     `PLAY_ON_DESKTOP` 462, `PLAY_ON_PLAYSTATION` 250, `PLAY_ON_XBOX` 172,
     `ACHIEVEMENT_IN_ACTIVITY` 124, `STREAM_ON_DESKTOP` 7, `PLAY_ACTIVITY` 5,
     `win` 1, `ACHIEVEMENT_IN_GAME` 1.
   - No `PLAY_ON_DESKTOP_V2` quest in the current dataset.
3. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit 1d6c372 on
     2026-12-09; open issues #118, #117, #116, #115, #114.
   - Herzchens/QuestUI: latest commit 27b0237 on 2026-12-15; PR #42 open.
   - mitsuki31/QuestFlow: latest commit 980f79d on 2026-12-21; PR #10 open.
   - 2geeky/phoenix-quest-completer: latest commit 01f5017 on 2026-12-23.
   - SimplyMar/Playmark: latest commit c3b1b36 on 2026-12-23.
   - lightopx/light (Quests Complete 0.14.0): commits ff73550 and 2bb0819 on
     2026-12-23.
   - New tools found: saintordevil/questCompleter, SUDIN010/discord-auto-quest,
     markterence/discord-quest-completer, nvckai/Discord-Web-Auto-Quest-Extension,
     nicola02nb/completeDiscordQuest, Masterain98/discord-quest-helper,
     dvapu/discord-quest-phantom, V0idpool/OrbKit-Quest-Completer,
     Lengader/OrbDesk and itskonv1/QuestCompleter.
   - The new tools add no new quest API field. Some use a token login, a QR
     session, a third-party catalog, a CDP browser or a server-side claim.
     The script does not copy those features.
4. Web searches and public pages.
   - Discord Multi-Quests press release, Video Quests and Orbs FAQ, December
     15 Orbs FAQ (Nitro 1.2x Orbs) and Reddit: no new quest endpoint or field.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **Footer account gates**: `tally` passed `state.mods.questStore` to
  `suspendedUntil` instead of `state.mods`. A store suspension never showed in
  the footer. It now passes the modules, so the footer count shows
  `QUEST ACCESS SUSPENDED` for a store or API suspension. It also shows
  `ENROLMENT BLOCKED` for an enrolment block, and the count title names the
  date.
- **Web history sync**: `syncHistory` used to stop when the client API was
  missing. It now calls `syncClaimed` with the modules or an empty object, so
  the web userscript reads `/api/v9` and then `/api/v10`
  `/quests/@me/claimed` with cookies. With no client API and no web session it
  keeps the old clear log line.
- **Web reward codes**: `afterClaimCode` no longer needs the client API for a
  reward-code quest, and `fetchRewardCode` reads `/api/v9` and then `/api/v10`
  `/quests/<id>/reward-code` with cookies when the client API is missing or
  fails. A claim reply with no code fetches the code right away. The old log
  lines stay for the client API and empty-code paths.
- **Web game data**: `loadGameData` reads `/api/v9` and then `/api/v10`
  `/applications/public?application_ids=<id>` with cookies when the client API
  is missing or fails. The web userscript now gets the real game name and exe.
- **Plan claim deadline**: `planText` adds `claim by 2h` or
  `claim window ended` to ready quests, so the copied plan matches the card.

## Checks

- `tools/round444.test.js` covers footer store suspension and enrolment block,
  the count title, web history sync, web reward code fetch, the claim reply
  code fetch, web game data and fallback, the plan claim deadline and the
  source pins.
- `tools/round439.test.js` sets `context.fetch = undefined` for the old
  no-API and no-fetch log line test.
- `tools/check.js` carries new invariants for the new helpers.
- `npm run check` and `npm run test:coverage` pass.
- Renders are refreshed in `docs/renders/`.
