# Round 82 research — game icon, reward facts, mobile activity note, Nitro credit goal and old redemption steps

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256
   `1401231520c5dfdd1eed6df88417cd7e4e55712526d8128199c01dd0685cf406` as
   round 18).
   - `assets` carries `game_tile`, `game_tile_light` and `game_tile_dark`.
   - `rewards_config.rewards[].approximate_count` is the approximate number of
     users who can claim a reward. After that count, later claimers get the
     next reward tier.
   - `rewards_config.assignment_method` is `1` ALL or `2` TIERED.
   - `user_status.claimed_tier` names the tier a user claimed.
   - Quest feature `36` is `MOBILE_ACTIVITY_QUEST`: the quest is a mobile
     activity quest.
   - Old quest configs can carry
     `messages.reward_redemption_instructions_by_platform`.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Rendered docs page `https://docs.discord.food/resources/quests` read with
   the Obscura headless browser (59,560 bytes of markdown). It matches the
   `quests.mdx` source: same reward fields, same feature list, same task list.
3. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, 3,713,530 bytes, same SHA-256
     `017aa5a90613879509bc850a2efebc8500986ea41c3465e759555df89f9a8343` as
     round 18. No new quest or field.
   - 1,159 quests carry a valid `game_tile_dark` and `game_tile_light` path;
     750 old quests carry a bare `game_tile` file name; 671 quests carry
     `PLACEHOLDER`. The CDN path is
     `https://cdn.discordapp.com/quests/<quest.id>/<file>` for both the new
     `quests/<id>/<file>` path and the old bare file name.
   - 16 rewards carry `approximate_count`; 2 quests use tiered rewards; 110
     quests carry feature `36` and all are `ACHIEVEMENT_IN_ACTIVITY` quests.
   - Two old quests carry `config.messages.reward_redemption_instructions_by_platform`.
4. Discord Support, "Discord Orbs FAQ" (updated 2026-12-15).
   - Nitro members get a 1.2x Orb multiplier on eligible quests starting
     May 8, 2026. This script already shows the base and Nitro amounts.
   - A Nitro credit costs 2,800 Orbs in the Orbs Shop. The Orb goal ladder now
     includes 2,800 with a `Nitro credit` note.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
5. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit `1d6c372` on
     2026-12-09, v4.11.7. Open issues #118, #117, #116, #115, #114, #111,
     #108, #97, #96, #59. No new commit or issue since round 18.
   - New tools found in the GitHub scan: red1gr/discord-quests,
     dragon-101/quest-index, iraqies/sidequest, lightopx/light,
     mitsuki31/QuestFlow, Hirato100/discord-quest-manager,
     Plyxen/discord-quests, dicyp-eng/Discord-Quest-Completer,
     RenVencord/Adventurer, Qyzom/Discord-Quest-GTK,
     dimalinau-lab/Discord-Game-Activity-Manager,
     Masterain98/discord-quest-helper, ScriptKittenss/Discord-Quest-Completer,
     namakuhans/Discord-Quest-Extension and
     MrPresidentWhite/discord-quest-completer. They add no new quest API field.
     Their token login, proxy sweep, focus spoof, Steam folder replacement,
     fingerprint spoofing and console/stream/achievement auto finish are not
     copied.
   - saintordevil/questCompleter still confirms the console start and stop
     flow needs a linked console, online presence and the real game. This
     script keeps console quests manual.
6. Web searches and public pages.
   - Discord Multi-Quests press release, Quests FAQ and Orbs FAQ: no new quest
     endpoint or field. Orb Challenges are an experiment with no public API in
     the docs.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **Game icon on the card**: `questIcon` reads `assets.game_tile`,
  `game_tile_dark` or `game_tile_light`, rejects `PLACEHOLDER` and bad paths,
  and builds `https://cdn.discordapp.com/quests/<id>/<file>`. `cardFor` adds
  the image over the plain icon; a broken image is removed so the plain icon
  stays. The image loads lazily.
- **Reward facts in details**: `rewardFacts` adds `limited ~300,000` from
  `approximate_count`, `tiered · 2 tiers` from a tiered reward list, and
  `claimed tier 2` from `user_status.claimed_tier`. `questDetails` includes
  the facts after the reward text.
- **Mobile activity note**: `taskOf` marks feature `36` as `mobileActivity`.
  The pill title says `Needs the mobile app` and `taskNote` says
  `finish in the Discord mobile app` instead of `credited by the activity`.
- **Nitro credit Orb goal**: `ORB_GOALS` adds `2800`. The goal button adds
  ` · Nitro credit`, the aria label adds `(Nitro credit)`, and the title says
  `Nitro credit costs 2,800 Orbs`.
- **Old redemption steps**: `redeemText` falls back to
  `config.messages.reward_redemption_instructions_by_platform` when the
  reward messages have no steps.

## Checks

- `tools/round451.test.js` covers `questIcon` for a new path, an old bare
  file, the dark and light fallback, a placeholder, a bad path and a bad id;
  the card image and the plain icon fallback; `rewardFacts` for limited,
  tiered and claimed tier; the mobile activity pill and note; the 2,800 Orb
  goal text, aria label and title; the config-level redemption fallback;
  source pins and line budget.
- `tools/orb-goal.test.js` updates the goal cycle for the new 2,800 step.
- `tools/check.js` carries new invariants for the new helpers and strings.
- `npm run check` and `npm run test:coverage` pass.
- Renders are refreshed in `docs/renders/` and `docs/screenshots/`.
