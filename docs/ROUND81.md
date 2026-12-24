# Round 81 research — CTA link chip, quest brand dot, equal Nitro suffix and err.code already claimed

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256
   `1401231520c5dfdd1eed6df88417cd7e4e55712526d8128199c01dd0685cf406` as
   round 17).
   - `cta_config` carries `link`, `button_label` and `subtitle`.
   - `colors` carries `primary` and `secondary` hex colors for each quest.
   - `POST /quests/{quest.id}/claim-reward` takes `location` and `platform`.
   - `cosponsor_metadata` and `video_metadata.messages.video_end_cta_*` are
     promotional fields; they are not needed to finish a quest.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Rendered docs page `https://docs.discord.food/resources/quests` read with
   the Obscura headless browser (59,560 bytes of markdown). It matches the
   `quests.mdx` source: same claim body, same CTA config, same reward fields.
   `docs.discord.foundation` did not answer from this network.
3. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, 3,713,530 bytes, same SHA-256
     `017aa5a90613879509bc850a2efebc8500986ea41c3465e759555df89f9a8343` as
     round 17. No new quest or field.
   - 1,209 quests carry `cta_config`; 126 manual quests have a CTA link that
     the card did not expose as a chip.
   - 1,421 quests carry `colors.primary`; the panel did not use the quest
     color.
   - 390 rewards have `premium_orb_quantity` higher than `orb_quantity`; no
     reward has an equal premium amount in this snapshot, but the code should
     not print `200 Orbs · 200 with Nitro` when they are equal.
4. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit `1d6c372` on
     2026-12-09, v4.11.7. Same open issues (#118, #117, #116, #115, #114,
     #111, #108, #97, #96, #59). No new commit or issue since round 17.
   - New tools found in the GitHub scan (Masterain98/discord-quest-helper,
     ScriptKittenss/Discord-Quest-Completer, namakuhans/Discord-Quest-Extension,
     RenVencord/Adventurer, Qyzom/Discord-Quest-GTK,
     dimalinau-lab/Discord-Game-Activity-Manager,
     MrPresidentWhite/discord-quest-completer) add no new quest API field.
     Their token login, proxy sweep, focus spoof, Steam folder replacement and
     fingerprint spoofing are not copied.
   - saintordevil/questCompleter `logic.ts` still confirms the reward modal
     order and the `260010` already-claimed code. A real error can carry the
     code on `err.code` as well as `err.body.code`.
5. Web searches and public pages.
   - Discord Multi-Quests press release, Quests FAQ and Orbs FAQ: no new quest
     endpoint or field.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **CTA link chip**: `ctaLink` returns the CTA link for a manual quest (or an
  old quest with `get_game_link`) and an empty string for a supported quest.
  `cardFor` adds a `link` chip, `copyCta` copies the link and logs
  `cta link copied for <name>`, and the click, Enter and Space handlers open
  it. `ctaText` now uses `ctaLink` so the details line and the chip agree.
- **Quest brand dot**: `brandColor` reads `config.colors.primary` and accepts
  only a six-digit hex color. `cardFor` adds a small `dqc-brand` dot before
  the quest name. A missing or bad color adds no dot.
- **Equal Nitro suffix**: `rewardMeta` and `rewardText` add `with Nitro` only
  when the Nitro amount is higher than the base amount.
- **Already claimed error code**: the `260010` check reads `err.body.code` or
  `err.code`, so a reply that carries the code on the error object still
  counts as done.

## Checks

- `tools/round450.test.js` covers `ctaLink`, the link chip on a manual quest
  and an old quest, no link chip on a supported quest, the clipboard copy and
  log line, `brandColor` and the brand dot, equal and higher Nitro amounts,
  the premium-only tier list, the `260010` error on `err.code`, source pins
  and line budget.
- `tools/round449.test.js` updates its `260010` source pin for the new check.
- `tools/check.js` carries new invariants for the new helpers.
- `npm run check` and `npm run test:coverage` pass.
- Renders are refreshed in `docs/renders/`.
