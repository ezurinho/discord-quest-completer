# Round 77 research — redemption help, code platform, new quest notes and missing exe notes

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256 as
   round 13).
   - The reward messages carry `redemption_instructions_by_platform` and the
     reward carries `redemption_link`. The dataset has real instructions for
     many reward codes, collectibles and Nitro trials, plus a few links such as
     `https://www.facebook.com/redeem?code={reward_code}`.
   - The reward code object carries `platform`, `tier` and `claimed_at`. The
     platform values are 0 cross-platform, 1 Xbox, 2 PlayStation, 3 Switch and
     4 PC.
   - The public application list is the same data Discord uses to match a
     running process. When a game has no Windows exe there, a stand-in cannot
     match it.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, same size as round 13, no new fields.
   - `redemption_instructions_by_platform` is present on 1,413 quests, with
     real text on many of them; `redemption_link` is present on 7 quests.
3. Public detectable application list
   `https://discord.com/api/v9/applications/detectable` (fresh GET, 13,494,931
   bytes, 25,871 applications).
   - New games such as Forza Horizon 6, GOALS, Arknights, EA Sports FC 27 and
     Enginefall have an empty `executables` list. A stand-in cannot match them.
4. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit 1d6c372 on
     2026-12-09, v4.11.7. Open issues: #118 console games quests, #116 Nitro
     1.2x bonus, #115 TOS update, #114 Phoenix support, #108 quest ignore API,
     #96 share one game session, #59 fingerprint spoofing.
   - New tools found: ScriptKittenss/Discord-Quest-Completer,
     dicyp-eng/Discord-Quest-Completer, namakuhans/Discord-Quest-Extension,
     max-4-3/quest-completer, MrPresidentWhite/discord-quest-completer,
     theheadofstate/Discord-Firefox-Automatic-Quest-Completer,
     RenVencord/Adventurer, Sinnisterly/DiscordQuestCompleter,
     apoapostolov/discord-quest-completer, Qyzom/Discord-Quest-GTK,
     TenZOstravy/Discord-Quest-Badge-Completer, kavtunov/discord-quest-completer
     and dimalinau-lab/Discord-Game-Activity-Manager.
   - Adventurer sends video progress for `WATCH_VIDEO_ON_MOBILE` too; this
     script already drives mobile video quests as video. Its focus spoof and
     auto-launch features are not copied.
   - Sinnisterly adds new quest notifications and says a game with no listed
     exe usually needs the real Steam install. Its Steam folder replacement and
     community path index are not copied.
   - markterence issues #75, #73, #61, #59, #57 and #53 report games with no
     executable. The script now says so in the log and details.
5. Web searches and public pages.
   - Discord update December 22, Multi-Quests press release, Orbs FAQ and
     APIBreak: no new quest endpoint or field.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **Reward redemption help**: `redeemText` reads
  `redemption_instructions_by_platform` (object or Map) and
  `redemption_link` from the reward list. It prefers platform 0, skips
  placeholder and default text, cleans markdown links and bold marks, cuts a
  long text at 140 characters and fills `{reward_code}` with the stored code.
  `questDetails` adds `redeem: <how>` and `redeem at <link>`.
- **Reward code platform and tier**: `codeMetaOf` reads `platform` and `tier`
  from the reward code reply. `fetchRewardCode` and `afterClaimCode` store them
  in `state.codeMeta`, and `codeMetaText` shows `Xbox`, `PlayStation`, `Switch`
  or `PC` and `tier N` in details. An account switch clears the code and its
  platform.
- **New quest notification**: `render` keeps a `state.lastIds` baseline. The
  first non-empty list sets it quietly. A new unclaimed quest sends one
  desktop notification with its name, reward and end time (`New quest` or
  `N new quests`). A claimed quest sends no note, a new quest that is already ready
  sends only the ready note, notifications off still moves the baseline, and an
  account switch takes a fresh baseline.
- **Missing exe note**: `gameDataFrom` marks a game with no Windows exe as
  `known: false`. `loadGameData` logs
  `no exe listed for <name> · Discord may need the real game`, and
  `gameDataNote` adds `no exe listed · Discord may need the real game` to
  details.

## Checks

- `tools/round446.test.js` covers the redemption text, placeholder skip,
  Map-shaped instructions, link with code, long text cut, code platform and
  tier, account switch cleanup, new quest notes, claimed quest skip,
  notifications off baseline, account switch baseline, missing exe flag, log
  line, details note and source pins.
- `tools/check.js` carries new invariants for the new helpers.
- `npm run check` and `npm run test:coverage` pass.
- Renders are refreshed in `docs/renders/`.
