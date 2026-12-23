# Round 79 research — reward expiry Nitro note, manual CTA link and old reward tag

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256
   `1401231520c5dfdd1eed6df88417cd7e4e55712526d8128199c01dd0685cf406` as
   round 15).
   - The reward object carries `expires_at`, `expires_at_premium` and
     `expiration_mode`. The modes are 1 normal, 2 premium extension and
     3 premium permanent.
   - The quest config carries `cta_config` with `link`, `button_label` and
     `subtitle`.
   - The reward object also carries `tag` in old payloads; the docs do not
     describe it.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, same ids and same fields as round 15.
   - 227 rewards carry `expiration_mode`: 197 mode 3 (premium permanent) and
     30 mode 1 (normal). No reward carries `expires_at_premium` in this
     snapshot, but the docs define it.
   - 1,209 quests carry `cta_config`. Many manual quests (movie activities,
     console quests, mobile quests) have a useful CTA link such as
     `Get Tickets`, `Watch Now`, `Join Server` or `Download`.
   - Three rewards have `tag: 1` and no `type`. They are old reward-code
     rewards with redemption instructions, so the old code read them as
     `no Orbs` and did not fetch their code.
3. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit 1d6c372 on
     2026-12-09, v4.11.7. Open issues: #118 console games, #117 premium Orb
     display and unsupported quest exclusions, #116 Nitro 1.2x bonus, #115 TOS,
     #114 Phoenix, #111 account-scoped quest exclusion API, #108 quest ignore
     API, #97/#96 shared game session, #59 fingerprint spoofing. No new issue
     or commit since round 15.
   - New tools found in round 15 (2geeky/phoenix-quest-completer,
     Amongsualpha2x/Discord-quest-completer, jenesuisquedepassage/orbe-by-turkey,
     CompetitiveCanister/Discord-Game-Emulator and dvapu/discord-quest-phantom)
     were checked again. Their Steam folder replacement, token login, proxy
     sweep, fingerprint spoofing and never-auto-claim choices are not copied.
4. Web searches and public pages.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **Reward expiry notes the Nitro perk**: `rewardExpiryText` reads
  `expires_at`, `expires_at_premium` and `expiration_mode` in snake_case and
  camelCase. It shows `reward expires <date>` and adds `Nitro keeps it` for
  mode 3, `Nitro until <date>` for mode 2 with a premium date, or `Nitro lasts
  longer` for mode 2 without a date.
- **Manual quests show their CTA link**: `ctaText` reads `cta_config` and
  returns `cta: <label> · <link>` for a quest the script cannot drive. A
  supported quest adds no CTA link.
- **Old reward tag reads as a reward code**: `rewardInfo` treats a reward with
  `tag: 1` and no `type` as a reward code, so the card names it and a claim
  fetches its code.

## Checks

- `tools/round448.test.js` covers reward expiry for normal, premium permanent,
  premium extension with and without a date, no date, camelCase fields and two
  rewards; the tag 1 reward code; CTA label, link, camelCase, supported quest,
  no CTA and a quest that has not started; source pins and line budget.
- `tools/check.js` carries new invariants for the new helpers.
- `npm run check` and `npm run test:coverage` pass.
- Renders are refreshed in `docs/renders/`.
