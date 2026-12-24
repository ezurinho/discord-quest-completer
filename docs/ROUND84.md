# Round 84 research — placeholder names, test task title, Nitro trial days and reward image

Date: 2026-12-23

## Sources

1. Discord Userdoccers, `quests.mdx` (fresh fetch, 1,239 lines, same SHA-256
   `1401231520c5dfdd1eed6df88417cd7e4e55712526d8128199c01dd0685cf406` as
   round 20).
   - `rewards_config.rewards[].asset` is the reward media asset and
     `asset_video` is its video variant.
   - `rewards_config.rewards[].quantity` is the days of fractional premium
     awarded for a Nitro trial.
   - `messages.quest_name`, `messages.game_title` and
     `messages.game_publisher` are the human-readable quest names.
   - `task_config_v2.tasks.<KEY>.messages.task_title` and
     `task_description` are the task text.
   https://docs.discord.food/resources/quests
   https://github.com/discord-userdoccers/discord-userdoccers/blob/master/pages/resources/quests.mdx
2. Rendered docs page `https://docs.discord.food/resources/quests` read with
   the Obscura headless browser (59,560 bytes of markdown). It matches the
   `quests.mdx` source: same reward fields, same feature list, same task list.
3. Public quest dataset `https://api.discordquest.com/api/quests` (fresh scan).
   - 1,421 quests, 3,713,530 bytes, same SHA-256
     `017aa5a90613879509bc850a2efebc8500986ea41c3465e759555df89f9a8343` as
     round 20. No new quest or field.
   - 2 quests carry `messages.quest_name: "PLACEHOLDER"`, 6 carry a
     `PLACEHOLDER` app name, 3 carry a `PLACEHOLDER` game title and 3 carry a
     `PLACEHOLDER` publisher. One reward carries a `PLACEHOLDER` name.
   - 24 quests carry the test task title `[Prod] Full-moon` with a real
     `task_description` such as `Find shelter from the Werwulf to earn 700
     Discord Orbs!`. The old details line showed the test title and hid the
     description.
   - 14 quests carry a Nitro trial reward (`type: 5`). The docs define
     `quantity` as the days of fractional premium, so a reward without a name
     can use that count.
   - 119 quests carry an image reward asset (`png`, `jpg`, `jpeg` or `webp`);
     227 carry a video asset (`mp4` or `webm`); 1,067 carry `PLACEHOLDER`.
     The reward CDN URL `https://cdn.discordapp.com/quests/<id>/<asset>` works
     for both the new `quests/<id>/<file>` path and an old bare file name
     (checked in round 20 with a public GET).
4. Discord Support, "Discord Orbs FAQ" (updated 2026-12-15).
   - Nitro members get a 1.2x Orb multiplier on eligible quests starting
     May 8, 2026. This script already shows the base and Nitro amounts.
   - A Nitro credit costs 2,800 Orbs in the Orbs Shop. The Orb goal ladder
     includes 2,800 with a `Nitro credit` note.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
5. Public quest tools (GitHub API and raw files).
   - nyxxbit/discord-quest-completer (Orion): latest commit `1d6c372` on
     2026-12-09, v4.11.7. Open issues #118, #117, #116, #115, #114, #111,
     #108, #97, #96, #59. No new commit or issue since round 20.
   - New tools found in the GitHub scan: wardoyowitwicky/discord-local-uncensored-ai-activity-utility-quest-auto-vecemar,
     max-4-3/quest-completer, Amongsualpha2x/Discord-quest-completer,
     theheadofstate/Discord-Firefox-Automatic-Quest-Completer,
     Sinnisterly/DiscordQuestCompleter, apoapostolov/discord-quest-completer,
     CompetitiveCanister/Discord-Game-Emulator, jenesuisquedepassage/orbe-by-turkey,
     TenZOstravy/Discord-Quest-Badge-Completer, kavtunov/discord-quest-completer,
     dvapu/discord-quest-phantom. They add no new quest API field. Their token
     login, proxy sweep, focus spoof, Steam folder replacement, fingerprint
     spoofing and console/stream/achievement auto finish are not copied.
6. Web searches and public pages.
   - Discord Multi-Quests press release, Quests FAQ and Orbs FAQ: no new quest
     endpoint or field. Orb Challenges are an experiment with no public API in
     the docs.
   - Reddit is blocked from this network; no Reddit data was used.

## What changed

- **Placeholder names**: `labelText` drops `PLACEHOLDER` (and the old typo
  `placehoder`) from quest, app, game, publisher, task and reward names. A
  quest with a placeholder name falls back to the game title, a real app name
  (not `Discord`) or its id. Details skip placeholder app, game and publisher
  names, and the plain `Discord` game title is not shown when the app name is
  missing.
- **Test task title**: a task title that starts with `[` (like
  `[Prod] Full-moon`) is skipped, so details show the real task description
  instead. A normal task title is kept.
- **Nitro trial day count**: a Nitro trial reward without a name uses its
  `quantity` field (`3 days of Nitro`, `1 day of Nitro`). A real reward name
  still wins.
- **Reward image in details**: `rewardIcon(quest)` reads the first reward with
  an image asset (`png`, `jpg`, `jpeg`, `webp` or `gif`) and builds the CDN
  URL. An open details box shows the image on the right. A placeholder, video
  asset, bad path or bad quest id adds no image, and a broken image is removed.
- **UI/UX pass**: Simple is truly simple. It hides the disabled Stop button,
  the pin and hide chips on cards and empty closing, ready and next lines.
  Advanced keeps every control and stat, with a full-width search box,
  card-like More stats and time budget blocks and a compact tools row. The
  header, cards, details box, empty state, dialogs and history rows share one
  look. A ready claim pill is filled gold, a checked box gets a soft ring,
  cards no longer lift on hover, and the header actions, Advanced tools and
  footer have named roles. New renders cover Advanced, light, details, setup
  check, prefs, history, empty and mobile Advanced.
- Tests: `tools/round453.test.js` and `tools/round454.test.js`; updated
  `package.json` (check script and `test:round453` / `test:round454`), version
  pins in round427–452.
