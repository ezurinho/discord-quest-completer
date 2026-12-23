# Round 76 research — public quest config, activity pills and paced actions

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256 as
   round 12).
   - `GET /quests/{quest.id}` returns the public quest config with no login:
     `id`, `config_version`, `starts_at`, `expires_at`, `features`,
     `application`, `assets`, `colors`, `messages`, `task_config_v2`,
     `rewards_config`, `share_policy` and `cta_config`. A live test with quest
     `1584628898098843690` returned 200 and 3,359 bytes.
   - `PLAY_ON_DESKTOP_V2` is struck through in the docs as deprecated.
   - The claim reply carries `claimed_at`, `entitlements`, `errors` and
     `entitlement_expiration_metadata`. A claimed quest example has
     `user_status: null`.
   - The reward code object carries `platform`, `tier` and `claimed_at`.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, same size as round 12, no new fields.
3. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit 1d6c372 on
     2026-12-09, v4.11.7, 7 open issues.
   - Herzchens/QuestUI: latest commit 27b0237 on 2026-12-15.
   - mitsuki31/QuestFlow: latest commit 980f79d on 2026-12-21.
   - 2geeky/phoenix-quest-completer: latest commit 01f5017 on 2026-12-23.
   - SimplyMar/Playmark: latest commit c3b1b36 on 2026-12-23.
   - lightopx/light (Quests Complete 0.14.0): latest commit 2bb0819 on
     2026-12-23.
   - saintordevil/questCompleter, SUDIN010/discord-auto-quest,
     markterence/discord-quest-completer, nvckai/Discord-Web-Auto-Quest-Extension,
     nicola02nb/completeDiscordQuest, Masterain98/discord-quest-helper,
     dvapu/discord-quest-phantom, V0idpool/OrbKit-Quest-Completer,
     Lengader/OrbDesk and r3aper007/Discord-Orbs-Quest-Completer add no new
     quest API field. Some use a token login, a QR session, a third-party
     catalog, a CDP browser or a server-side claim. The script does not copy
     those features.
4. Web searches and public pages.
   - Discord update December 22, Multi-Quests press release, Orbs FAQ and
     APIBreak: no new quest endpoint or field.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **Public quest config for page quests**: quests read from the Quests page
  DOM had only a title and a card. `fetchQuestConfig` reads
  `GET /api/v9/quests/<id>` and then `/api/v10/quests/<id>` with no cookies and
  no cache, caches the reply and drops the cache on failure. `enrichQuests`
  fills up to 20 quests in batches of 4, and `enrichDomQuests` updates the
  current list in place and repaints. `loadQuests`, mount and the pulse call
  it, so a DOM card gets the real name, task target, base Orbs, Nitro Orbs,
  claim deadline and end date.
- **Activity pills**: `pillState` now shows `DONE` for a done activity even
  when it is blocked, `CLAIM` for a done unclaimed activity, and `RUNNING`
  while the activity is beating. The beat guard requires a joined activity
  (`enrolledAt`), so a paused or unjoined activity sends no heartbeat, and the
  beat paints the card when it starts and when it ends.
- **Paced actions wait for the last request**: `pumpActions` is async and
  awaits `row.run()` before it starts the gap timer. `queueJoin` returns the
  `joinOrRetry` promise. Stop bumps `actionGen` and clears `actionBusy`, so a
  stopped queue cannot run later.
- **Claim history time**: `claimOutcome` returns `at` from `claimed_at` or
  `claimedAt`. `claim` stores that time, merges the fresh status and uses the
  fresh `claimedAt` first, then the reply time, then the local clock. History
  gets the real time and the claimed Orbs. `claimedRows` falls back to the
  quest end date when `claimed_at` is missing.
- **Reply status merges progress keys**: `mergeStatus` merges each progress
  key into the old Map or object instead of replacing the whole progress, so
  an OR quest keeps the best progress from another key.
- **Game data retry**: `loadGameData` treats a status of 400 or more as a
  failure, tries `/api/v9` and then `/api/v10` on the web, and deletes the
  cache entry when the read returns null or throws, so the next try asks
  again.
- **Balance fallback**: `refreshBalance` tries the client API, then
  `/api/v10` and then `/api/v9` with cookies, and logs `balance unavailable`
  with the reason.
- **Start without the client API**: `runOnce` logs
  `no client API · cannot send progress · reload the page or use the desktop
  app` and stops instead of doing nothing. The stream key is set on mount and
  cleared on Stop.
- **Setup check API quests**: `doctorInfo` counts quests loaded from the
  client API, so the setup check no longer asks for the Quests page when the
  API works.

## Checks

- `tools/round445.test.js` covers the public config fetch, cache, retry and
  DOM enrichment, `loadQuests` enrichment, activity pills, paused and unjoined
  beats, paced joins, claim history time and Orbs, progress key merge, game
  data fallback and retry, balance fallback, setup check and the source pins.
- `tools/round441.test.js` expects the new `at` field from `claimOutcome`.
- `tools/check.js` carries new invariants for the new helpers.
- `npm run check` and `npm run test:coverage` pass.
- Renders are refreshed in `docs/renders/`.
