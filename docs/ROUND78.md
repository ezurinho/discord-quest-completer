# Round 78 research — platform redemption steps, Nitro total, manual reasons and new quest count

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256
   `1401231520c5dfdd1eed6df88417cd7e4e55712526d8128199c01dd0685cf406` as
   round 14).
   - `redemption_instructions_by_platform` is a map of platform to text. The
     platform values are 0 cross-platform, 1 Xbox, 2 PlayStation, 3 Switch and
     4 PC.
   - `rewards_config.platforms` lists the platforms the reward can be redeemed
     on.
   - The reward code object carries `platform` and `tier`.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, same ids and same fields as round 14.
   - `redemption_instructions_by_platform` is on 1,413 quests. Platform keys:
     0 on 1,410, 1 on 2, 2 on 2, 3 on 1, 4 on 4.
   - Four quests have platform-specific steps. Monster Hunter Wilds has steps
     for Xbox, PlayStation and PC but no cross-platform step, so the old code
     showed the Xbox step for every code. Sky Runners V2 has a cross-platform
     step and a step for each platform, so a code platform should pick its own
     step.
   - `rewards_config.platforms` is `[0]` on 1,406 quests, `[0,1,2,3,4]` on 1,
     `[4]` on 1 and `[1,2,4]` on 1.
   - 29 instruction texts use single-star markdown.
3. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit 1d6c372 on
     2026-12-09, v4.11.7. Open issues: #118 console games, #117 premium Orb
     display and unsupported quest exclusions, #116 Nitro 1.2x bonus, #115 TOS,
     #114 Phoenix, #111 account-scoped quest exclusion API, #108 quest ignore
     API, #97/#96 shared game session, #59 fingerprint spoofing.
   - Orion #116 reports that a Nitro account sees the base Orb amount instead
     of the boosted amount. This script already shows both (`200 Orbs · 240
     with Nitro`); the footer and Orbs bar now also show the total with Nitro.
   - Orion #117 explains unsupported quests instead of hiding them. This script
     already lists them; details and the pill title now name the missing app id
     or voice channel.
   - New tools found: 2geeky/phoenix-quest-completer, Amongsualpha2x/
     Discord-quest-completer, jenesuisquedepassage/orbe-by-turkey,
     CompetitiveCanister/Discord-Game-Emulator and dvapu/discord-quest-phantom.
     Their Steam folder replacement, token login, proxy sweep, fingerprint
     spoofing and never-auto-claim choices are not copied.
4. Web searches and public pages.
   - Discord user object `premium_type` is an OAuth2 field, so this script does
     not try to read the Nitro state. It shows the base and Nitro totals.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **Platform redemption steps**: `platformsText` reads
  `rewards_config.platforms` and returns `redeem on Xbox, PlayStation, PC`,
  `redeem on PC` or `redeem on any platform`. `redeemText` tries the reward
  code platform first, then the cross-platform step. When the platform is
  unknown and there is no cross-platform step, it lists the platforms instead
  of showing one wrong platform. Single-star markdown is cleaned.
- **Nitro total**: `nitroTotalOf` adds the premium amount for each reward and
  the top tier for a tiered quest. The footer count and the Orbs bar show the
  total with Nitro when it is higher than the base total.
- **Manual reasons**: details and the pill title show `no app id · finish by
  hand` for a game with no app id and `join a voice channel first` for an
  activity with no voice key.
- **New quest count**: a note for more than one new quest adds `+N more`, and
  a hidden or opted-out new quest sends no note.

## Checks

- `tools/round447.test.js` covers platform steps, platform list fallback,
  single-star cleaning, code platform preference, Nitro total for base, mixed
  and tiered rewards, footer and Orbs bar text, manual reasons, new quest
  count, hidden and opted-out skips, source pins and line budget.
- `tools/check.js` carries new invariants for the new helpers.
- `npm run check` and `npm run test:coverage` pass.
- Renders are refreshed in `docs/renders/`.
