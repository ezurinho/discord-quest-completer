# Round 67 research — reward truth and paced joins

Date: 2026-12-22

## Sources

1. Discord Support, "Discord Quests FAQ". Lists the quest types, the mobile
   beta, the daily cap (ages 13 to 17 can complete three quests per day) and
   the Nitro perk: Nitro subscribers can claim 1.2x more Orbs on Orb quests
   (Beta). Also says Discord-specific rewards such as Avatar Decorations and
   Orbs are added to the account once claimed.
   https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
2. Discord Userdoccers, "Quests". Documents the quest config, `task_config_v2`
   with `join_operator` (`and` or `or`), the task types (`STREAM_ON_DESKTOP`,
   `PLAY_ON_DESKTOP`, `PLAY_ON_DESKTOP_V2`, `PLAY_ON_XBOX`,
   `PLAY_ON_PLAYSTATION`, `WATCH_VIDEO`, `WATCH_VIDEO_ON_MOBILE`,
   `PLAY_ACTIVITY`, `ACHIEVEMENT_IN_GAME`, `ACHIEVEMENT_IN_ACTIVITY`) and the
   rewards config: `assignment_method` (1 ALL, 2 TIERED), `rewards_expire_at`,
   reward types 1 REWARD_CODE, 2 IN_GAME, 3 COLLECTIBLE, 4 VIRTUAL_CURRENCY,
   5 FRACTIONAL_PREMIUM, plus `orb_quantity`, `premium_orb_quantity`,
   `quantity`, `expires_at`, `expires_at_premium` and `expiration_mode`.
   https://docs.discord.food/resources/quests
3. Public quest dataset, `GET https://api.discordquest.com/api/quests`
   (read-only, no login), scanned on 2026-12-22: 1,419 quests.
   - 390 quests carry `premium_orb_quantity` and every one is 1.20x the base
     `orb_quantity` (for example 200 base, 240 with Nitro).
   - 369 quests have no Orbs: 236 collectibles, 121 reward codes, 14 Nitro
     trials and 1 in-game item. Many have a reward name such as
     "Goose Thug" or "Orange Buddy Jetpack".
   - 1,407 quests have `rewards_expire_at`; it is usually 30 days after the
     quest ends (one is 24 hours before the end).
   - 671 quests offer `WATCH_VIDEO_ON_MOBILE`; 779 have two tasks, mostly
     `WATCH_VIDEO` plus `WATCH_VIDEO_ON_MOBILE` with `join_operator: or`.
     Three use `and` and each has a single task.
   - 7 quests use `STREAM_ON_DESKTOP`, 124 use `ACHIEVEMENT_IN_ACTIVITY`,
     1 uses `ACHIEVEMENT_IN_GAME` with `account_link_instructions`, and 1 uses
     an unknown key `win` with `event_name`, `title` and `description` (a
     Krunker Strike FRVR activity).
   - 2 quests use tiered rewards (`assignment_method: 2`), both reward codes.
   - No quest in the dataset uses `PLAY_ON_MOBILE` yet, but the type list in
     awadul/discordquestmanager includes it.
   https://discordquest.com/document/
4. Masterain98/discord-quest-helper issue #237. A user got a warning from
   Discord after video and simulated game use. A comment says accepting 13
   quests all at once is impossible in the app and suggests random delays and
   slower quests.
   https://github.com/Masterain98/discord-quest-helper/issues/237
5. nyxxbit/discord-quest-completer (Orion) issue #59. Discord enforcement:
   four to five weeks of consistent use led to a 14 day quest restriction.
   The issue also explains why Orion does not forge `executable_fingerprint`
   and reads `QuestStore.isProgressingOnDesktop(questId)` instead.
   https://github.com/nyxxbit/discord-quest-completer/issues/59
6. Herzchens/QuestUI README. Shows the base and boosted Orb quantities that
   Discord provides (`orbQuantity` and `premiumOrbQuantity`) and does not
   multiply Orbs itself.
   https://github.com/Herzchens/QuestUI
7. Discord Support, "Discord Orbs FAQ". The 1.2x Quest Orb bonus for Nitro
   started on 8 May 2026. Trial and gifted Nitro count; Nitro Basic and Nitro
   through credits do not.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
8. cmxau/discord-quest-completer README. The project is no longer maintained
   and warns that Discord sends warnings for "unusual Quest activity". It
   also notes newer quests that pair a running game with a Steam install.
   https://github.com/cmxau/discord-quest-completer
9. xPokerr/discord-quest-automator README. Has an "Incomplete only" filter,
   notes that the claim button can open a captcha, and does not recommend the
   activity OAuth path.
   https://github.com/xPokerr/discord-quest-automator
10. saintordevil/questCompleter README. Auto-enrolls the quest that ends
    soonest first, uses the native claim flow for captchas and backs off on
    errors.
    https://github.com/saintordevil/questCompleter
11. awadul/discordquestmanager `types.ts`. Lists `PLAY_ON_MOBILE`,
    `taskConfigV2.join_operator`, `orbQuantityClaimed` and
    `orb_quantity_claimed`.
    https://github.com/awadul/discordquestmanager/blob/main/types.ts

## What 4.37.0 changes

- **Nitro bonus Orbs**: `nitroOrbsOf` reads `premium_orb_quantity` when it is
  higher than the base amount. Cards and details show `200 Orbs · 240 with
  Nitro`. `orbsOf` stays the base amount, so sorting, filters and the Orb goal
  keep one number.
- **Non-Orb rewards**: `rewardInfo` reads reward types 1 to 5 and the reward
  name (`messages.name`, `name`, `messages.reward_name`). Cards show
  `collectible: Goose Thug`, `reward code: ...`, `in-game item: ...` or
  `Nitro trial: ...` instead of nothing. Details show the same text instead
  of `no Orbs`.
- **Claim window**: details show `claim by <date>` from `rewards_expire_at`.
- **Claimed Orbs**: the claim history uses `orbQuantityClaimed` /
  `orb_quantity_claimed` when Discord reports it, so a Nitro user sees the
  real 240 in history, today Orbs and the session summary.
- **Tiered rewards**: `orbsOf` takes the top tier for `assignment_method: 2`
  instead of adding every tier.
- **Task names**: `PLAY_ON_MOBILE` is a mobile quest (manual, "Needs the
  mobile app"), not a desktop game. `STREAM_ON_DESKTOP` says "Needs Go Live
  with a friend". Console quests name Xbox or PlayStation. Achievements name
  the activity, the game or the app. An unknown key with an event or a title
  (like `win`) is credited by the app, not faked as a desktop game. Details
  show the task title and description and a link note when Discord sends
  `account_link_instructions`.
- **Paced joins and claims**: joins and auto-claims go out one at a time with
  a random 2.5 to 6.5 second gap. At Start, the quest that ends first is
  joined first. `claim all` waits the same gap between claims. Stop clears
  the queue. Manual single claims stay immediate.
- **Setup check**: two new rows show the enrolment block date and the quest
  access state.

## What 4.37.0 does not do

- No `executable_fingerprint` forging and no activity OAuth path.
- No captcha bypass: a refused claim still asks the user to press CLAIM on
  the card.
- No Multi-Quests campaign fields: the public dataset has no campaign or
  bonus-reward field yet, so there is nothing real to read.
