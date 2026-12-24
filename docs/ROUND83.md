# Round 83 research — theme game icon, reward code platform, co-sponsor and reward filter

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256
   `1401231520c5dfdd1eed6df88417cd7e4e55712526d8128199c01dd0685cf406` as
   round 19).
   - `assets.game_tile_light` is the game icon for light backgrounds and
     `assets.game_tile_dark` is the game icon for dark backgrounds.
   - `rewards_config.platforms` lists the platforms a reward can be redeemed
     on: `0` cross-platform, `1` Xbox, `2` PlayStation, `3` Switch, `4` PC.
   - `claim-reward` takes a `platform` field: the platform to claim the reward
     for.
   - `cosponsor_metadata` carries `name`, `logotype` and
     `redemption_instructions`.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Rendered docs page `https://docs.discord.food/resources/quests` read with
   the Obscura headless browser (59,560 bytes of markdown). It matches the
   `quests.mdx` source: same reward fields, same feature list, same task list.
3. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, 3,713,530 bytes, same SHA-256
     `017aa5a90613879509bc850a2efebc8500986ea41c3465e759555df89f9a8343` as
     round 19. No new quest or field.
   - 1,159 quests carry a valid `game_tile_dark` and `game_tile_light` path;
     750 old quests carry a bare `game_tile` file name; 671 quests carry
     `PLACEHOLDER`. In sampled quests the light tile is a different file from
     the main and dark tile, so the light theme should use the light tile.
   - Three reward code quests carry a non-zero platform list:
     Sky Runners V2 `[0, 1, 2, 3, 4]`, THE FIRST DESCENDANT `[4]` and
     Monster Hunter Wilds `[1, 2, 4]`. The old claim body sent platform `0`
     for every reward code, which is not in the last two lists.
   - One quest carries `cosponsor_metadata`: WoW x Mtn Dew with co-sponsor
     Mountain Dew and extra redemption instructions.
   - Feature `44` appears on 77 quests and feature `47` on 7 quests. The docs
     do not name them yet, so the script does not use them.
4. Discord Support, "Discord Orbs FAQ" (updated 2026-12-15).
   - Nitro members get a 1.2x Orb multiplier on eligible quests starting
     May 8, 2026. This script already shows the base and Nitro amounts.
   - A Nitro credit costs 2,800 Orbs in the Orbs Shop. The Orb goal ladder
     includes 2,800 with a `Nitro credit` note.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
5. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit `1d6c372` on
     2026-12-09, v4.11.7. Open issues #118, #117, #116, #115, #114, #111,
     #108, #97, #96, #59. No new commit or issue since round 19.
   - New tools found in the GitHub scan: red1gr/discord-quests,
     dragon-101/quest-index, iraqies/sidequest, lightopx/light,
     mitsuki31/QuestFlow, Hirato100/discord-quest-manager,
     Plyxen/discord-quests, dicyp-eng/Discord-Quest-Completer,
     RenVencord/Adventurer, Qyzom/Discord-Quest-GTK,
     dimalinau-lab/Discord-Game-Activity-Manager,
     Masterain98/discord-quest-helper, ScriptKittenss/Discord-Quest-Completer,
     namakuhans/Discord-Quest-Extension, NirussVn0/easy-quest-tui,
     aminaraaozora/discord-quests-notifier, elowency/voltrix-orbs-radar,
     SimplyMar/Playmark, 2geeky/phoenix-quest-completer and
     Lovelycrxshx/Discord-phonix-quest-complete. They add no new quest API
     field. Their token login, proxy sweep, focus spoof, Steam folder
     replacement, fingerprint spoofing and console/stream/achievement auto
     finish are not copied.
   - Herzchens/QuestUI shows reward kinds (Orbs, reward code, collectible,
     in-game, Nitro credits) and a Nitro multiplier badge. This round adds
     reward kind filters but does not guess a multiplier when Discord sends
     no premium amount.
6. Web searches and public pages.
   - Discord Multi-Quests press release, Quests FAQ and Orbs FAQ: no new quest
     endpoint or field. Orb Challenges are an experiment with no public API in
     the docs.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **Theme game icon**: `questIcon(quest, theme)` reads the panel theme and
  picks `game_tile_light` in the light theme, `game_tile_dark` in the dark and
  rgb themes, then `game_tile`, then the other tile. A placeholder or bad path
  is skipped. The theme button re-renders the cards so the icon swaps at once.
- **Reward code platform**: `claimPlatform(quest, kind)` picks platform `0`
  when the list has cross-platform, else `4` (PC) when the list has PC, else
  the first valid platform. A reward code claim uses that platform. An
  in-game reward keeps the first configured platform, and other rewards stay
  cross-platform. Old `reward_code_platforms` lists are read too.
- **Co-sponsor**: `cosponsorOf(quest)` reads `cosponsor_metadata.name` and
  `redemption_instructions`. Details add `co-sponsor <name>`. When a reward
  has no steps and no link, `redeemText` uses the co-sponsor steps.
- **Reward filter**: the reward filter cycles `all`, `orbs`, `code`,
  `collectible`, `nitro`, `ingame` and `other`. `rewardKind` reads the reward
  type, so a reward code, collectible, Nitro trial and in-game reward each
  have their own filter. The empty view names the active reward filter.
- Tests: `tools/round452.test.js`; updated `tools/reward-filter.test.js`
  (new cycle and reward types), `tools/copy-plan.test.js` (new filter cycle),
  `tools/round451.test.js` (new icon signature), `tools/check.js` (new
  invariants), `package.json` (check script and `test:round452`), version pins
  in round427–451.
