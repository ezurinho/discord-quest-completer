# Round 80 research — reward modal claim body, already claimed reply, CTA subtitle and old quest fields

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256
   `1401231520c5dfdd1eed6df88417cd7e4e55712526d8128199c01dd0685cf406` as
   round 16).
   - `POST /quests/{quest.id}/claim-reward` takes `location` (the content
     location where the action started) and `platform` (the platform to claim
     the reward for).
   - Content location `11` is `QUEST_HOME_DESKTOP` and `25` is `REWARD_MODAL`.
   - Platform values are `0` cross-platform, `1` Xbox, `2` PlayStation, `3`
     Switch and `4` PC.
   - `cta_config` carries `link`, `button_label` and `subtitle`.
   - `cosponsor_metadata` and `video_metadata.messages.video_end_cta_*` are
     promotional fields; they are not needed to finish a quest.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, 3,713,530 bytes, same SHA-256
     `017aa5a90613879509bc850a2efebc8500986ea41c3465e759555df89f9a8343` as
     round 16. No new quest or field.
   - 116 manual quests carry a CTA subtitle that details did not show.
   - Two old quests (`V2.2` and `Erangel Classic`) carry
     `reward_code_platforms`, `reward_code_expires_at`, `application_name`,
     `application_id` and `get_game_link` at the config top level. The old
     code read only `rewards_config.platforms` and `config.application`, so
     those fields were lost.
   - One in-game reward (`Mom, I’m Winning`) has `type: 2` and
     `rewards_config.platforms: [0]`. No tiered reward is in this snapshot,
     but the docs and old tests still cover tiered rewards.
3. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit `1d6c372` on
     2026-12-09, v4.11.7. Same open issues (#118, #117, #116, #115, #114,
     #111, #108, #97, #96, #59). No new commit or issue since round 16.
   - saintordevil/questCompleter (Vencord userplugin, checked this round):
     `logic.ts` shows Discord's reward modal order and claim body. A Nitro
     trial wins over a collectible, a collectible wins over an in-game reward,
     an in-game reward wins over Orbs, and Orbs win over a reward code. Only
     the in-game modal uses the first configured platform; every other modal
     claims as cross-platform `0`. The reward code modal uses location `25`
     and every other modal uses `11`. It also names error code `260010`
     (user already claimed a reward) and reads a nested `user_status` claimed
     time.
   - New tools found in the GitHub scan (Masterain98/discord-quest-helper,
     ScriptKittenss/Discord-Quest-Completer, namakuhans/Discord-Quest-Extension,
     RenVencord/Adventurer, Qyzom/Discord-Quest-GTK,
     dimalinau-lab/Discord-Game-Activity-Manager,
     MrPresidentWhite/discord-quest-completer) add no new quest API field.
     Their token login, proxy sweep, focus spoof, Steam folder replacement and
     fingerprint spoofing are not copied.
4. Web searches and public pages.
   - Discord Multi-Quests press release, Quests FAQ and Orbs FAQ: no new quest
     endpoint or field.
   - Discord error code list: `260010` is "User has already claimed a reward
     for the given quest".
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **Claims follow Discord's reward modal**: `claimModalKind` picks the modal
  from the reward list with Discord's order (Nitro trial, collectible,
  in-game, Orbs, reward code). `claimBody` sends `location: 25` for a reward
  code, `location: 11` for every other reward, and the first configured
  platform for an in-game reward. Every other reward sends platform `0`.
  `claim` now uses `claimBody` instead of `enrollBody`.
- **Already claimed and nested replies**: a `260010` reply sets the quest
  claimed, saves it as done, logs `already claimed <name>` and is not retried.
  `claimOutcome` reads a nested `user_status`, `userStatus`,
  `quest_user_status` or `questUserStatus` claimed time.
- **CTA subtitle and old quest fields**: `ctaText` adds the CTA subtitle
  between the label and the link, and falls back to `get_game_link` for an old
  quest with no CTA config. `questDetails` reads `application_name` and
  `application_id` when `config.application` is missing. `platformsText` reads
  `reward_code_platforms` when `rewards_config.platforms` is missing, and
  details show the platform list beside the redemption text when it adds
  something.
- **Tiered Orbs keep base and Nitro apart**: `orbsOf` uses the base tier
  amount (falling back to the Nitro amount only when there is no base), and
  `orbPair` picks the higher Nitro amount when two tiers share the same base.

## Checks

- `tools/round449.test.js` covers the reward modal order, claim body platform
  and location, the real claim request body, nested claim replies, the
  `260010` already-claimed path, CTA subtitle, old game link, old application
  name, old reward code platform list, no duplicate platform line, tiered base
  and Nitro amounts, tier ties, source pins and line budget.
- `tools/check.js` carries new invariants for the new helpers.
- `npm run check` and `npm run test:coverage` pass.
- Renders are refreshed in `docs/renders/`.
