# Changelog

## 4.64.0 — 2026-12-31

- **New check `lock_deps`**: compares `package.json` `dependencies` and `devDependencies` with the root package entry (`packages[""]`) in `package-lock.json`. Missing, extra or changed ranges report `mismatch: dependencies (...), devDependencies (...)`; invalid package dependency maps report `package.json dependencies are invalid`; observation now runs 15 checks.
- **New action `sync_lock_deps`**: copies the dependency maps from `package.json` into the `package-lock.json` root entry, removes empty root fields, keeps the rest of the lock file intact, supports `dryRun`, returns honest missing, invalid and browser messages, and is idempotent.
- **Streak decay**: `agentStreakFactor(memory, kind, context, now)` now fades a failure streak with age. A fresh streak keeps the full factor; a streak is halved after 7 days without a new failure and decays toward 1 using the same 7 day half-life. `decide` passes the observation timestamp, so old failure streaks stop pulling a score down forever.
- **Docs and tests**: `docs/ROUND94.md`, README repo agent section, `docs/VERIFY.md` steps, new invariants in `tools/check.js`, version pins in round427–463 and `tools/round464.test.js`.

## 4.63.0 — 2026-12-31

- **New check `lock_meta`**: checks that `package.json` has a name and version, `package-lock.json` is valid JSON with `packages[""]`, and the lock top-level `name` and `version` plus `packages[""].name` and `packages[""].version` match `package.json`. Missing or invalid files report a clear detail; a mismatch reports `mismatch: name (...), version (...), packages name (...), packages version (...)`; the check reports its own `ms`, and observation now runs 14 checks.
- **New action `sync_lock_meta`**: copies `name` and `version` from `package.json` into the lock top-level fields and the root package entry, keeps the rest of `package-lock.json` intact, supports `dryRun`, returns honest messages for missing or invalid files, is idempotent, and returns the browser message in the panel.
- **Context streak penalty**: `agentStreakFactor(memory, kind, context)` now also counts the trailing run of failures for that exact kind and context in memory history. The score uses the larger of the kind failure streak and the context failure run, so a context that keeps failing ranks lower even after another context succeeds or a block cooldown ends. A kind or context with a streak of 0 or 1 keeps the plain score; a streak of 2 or more uses `1 / (1 + 0.25 * (streak - 1))`.
- **Docs and tests**: `docs/ROUND93.md`, README repo agent section, `docs/VERIFY.md` steps, new invariants in `tools/check.js`, version pins in round427–462 and `tools/round463.test.js`.

## 4.62.0 — 2026-12-30

- **Workflow pin check and action**: `workflow_pins` checks that every `uses:` action in `.github/workflows/*.yml` is pinned to a 40-character commit SHA and has a version label comment (`# v...`). Local `./` actions and `docker://` refs are skipped. New action `pin_workflow_actions` replaces a tag ref with a known pinned SHA from another workflow when the action and tag match, or adds a missing label from a known pin, supports `dryRun`, fails honestly with `manual pin needed` when no local pin exists, and is idempotent.
- **Streak penalty**: the candidate score now multiplies by a streak factor: `1` for a kind with a failure streak of 0 or 1, and `1 / (1 + 0.25 * (streak - 1))` for a kind with 2 or more failures in a row. After a block cooldown ends, healthy open actions rank above the recovering kind; the plain `base * (0.25 + 0.75 * score_rate)` score is unchanged for kinds without a failure streak.
- **Observation**: `workflow_pins` joins the timed checks and reports its own `ms`; observation now runs 13 checks. `docs/ROUND92.md` becomes the round doc the docs check expects.
- **Docs and tests**: `docs/ROUND92.md`, README repo agent section, `docs/VERIFY.md` steps, new invariants in `tools/check.js`, version pins in round427–461 and `tools/round462.test.js`.

## 4.61.0 — 2026-12-30

- **Explore bonus**: when memory already has tries, an action kind with zero tries gets a `0.02` exploration bonus on its score. The agent tries a new useful action before ignoring it; tried kinds keep the plain `base * (0.25 + 0.75 * score_rate)` score and a fresh memory scores the same as before.
- **New check and action**: `check_dupes` checks that `package.json` `check` has no duplicate steps; `dedupe_check_script` removes duplicates while keeping the first occurrence, supports `dryRun` and is idempotent.
- **Observation**: `check_dupes` joins the timed checks and reports its own `ms`; observation now runs 12 checks.
- **Docs and tests**: `docs/ROUND91.md`, README repo agent section, `docs/VERIFY.md` steps, new invariants in `tools/check.js`, version pins in round427–460 and `tools/round461.test.js`. The `7 day half-life`, `recency-weighted` rate, `Block cooldown` and `sync_check_tests` behavior from 4.60.0 stays the same.

## 4.60.0 — 2026-12-30

- **Time-aware recency**: the recency-weighted rate now fades outcomes by age in whole days relative to the newest outcome of that kind (7 day half-life). Several runs on one day keep the positional weights; an outcome a week older counts half and two weeks older counts a quarter. A stale win or loss fades toward the all-time rate instead of dominating the score.
- **Block cooldown grows**: the block cooldown starts at 6 hours on the second failure and doubles for each extra failure, capped at 24 hours. A success clears the block and resets the streak, so the next block starts at 6 hours again.
- **New check and action**: `check_tests` checks that every `tools/*.test.js` file runs in `npm run check`; `sync_check_tests` appends the missing test steps to `package.json` safely and is idempotent. It also wired `copy-day.test.js`, `next-deadline.test.js` and `panel-dom.test.js` into `npm run check`.
- **Docs and tests**: `docs/ROUND90.md`, README repo agent section, `docs/VERIFY.md` steps, new invariants in `tools/check.js`, version pins in round427–459 and `tools/round460.test.js`.

## 4.59.0 — 2026-12-29

- **Repo agent learning**: the score now blends three rates with a prior weight of 4: the all-time Laplace rate for the kind, a recency-weighted rate over the last 8 outcomes of that kind (newest weight 1, then 1/2, 1/4, ...) and the Laplace rate for that exact kind and context. Recent wins and context wins lift a candidate faster; recent losses and context losses drop it faster.
- **Failure streak**: each kind keeps a `streak` counter of consecutive failures that resets to 0 on a win. `status` and `status --json` show `rate`, `confidence` (`tries / (tries + 4)`) and `streak` for each kind.
- **Block cooldown**: a blocked entry now carries an `until` time (6 hours by default). While the cooldown runs the candidate is skipped; after it the agent may try it again, a new failure moves the cooldown forward and a success clears the block.
- **Explore and report**: when the top candidate is blocked, the cycle picks the next open candidate and sets `explored: true` in the JSON report and in the CLI output.
- **New check and action**: `round_scripts` checks that the newest `tools/roundNNN.test.js` has a `test:roundNNN` script and runs in `npm run check`; `sync_test_script` fixes `package.json` safely and is idempotent.
- **Observation**: each check carries `ms`, the observation carries `duration_ms`, and when `tools/check.js` passes its own build check replaces the separate `tools/build.js --check` spawn.
- **Check speed**: `npm run check` no longer runs the same smoke modes twice; `tools/smoke-modes.test.js` already runs all 15 with a result-line check, so the check job keeps headroom under its 10 minute limit.
- **Docs and tests**: `docs/ROUND89.md`, README repo agent section, `docs/VERIFY.md` steps, new invariants in `tools/check.js`, version pins in round427–458 and `tools/round459.test.js`.

## 4.58.0 — 2026-12-29

- **Repo agent**: the repo now has one small agent with no LLM and no chat. The loop is OBSERVE (version pins, build freshness, checksums, `tools/check.js`, the English gate, README truth, docs, the panel map, tests, CI state, dependencies and memory health), DECIDE with rules, ACT with safe idempotent fixes, and LEARN from `.agent/memory.json`. The score is `base * (0.25 + 0.75 * rate(kind))`, where `rate` is the learned success rate with a Laplace prior of 0.5. An action that fails twice for the same kind and context is blocked and skipped; a success clears the block.
- **CLI**: `node tools/agent-cli.mjs run [--dry-run] [--json]`, `status [--json]` and `reset-memory`. Memory lives in `.agent/memory.json` and archives to `.agent/memory.archive-<ts>.json` on reset.
- **Actions**: sync version pins, rebuild the console script and userscript, refresh `SHA256SUMS.txt`, refresh `docs/PANEL-MAP.md` line numbers, repair agent memory, and honest failure for steps that need a person (English copy, README truth, docs sections, failing tests).
- **Panel**: one agent line in the footer with its own flat style and light theme colours. It shows the last decision, hit rate and blocked count, and a click or Enter runs a browser cycle; the browser keeps the same memory schema in local storage under `dqc-agent-memory`.
- **Budget**: the paste wall moves from 1,300 to 1,600 lines for the agent core; the build keeps at least 25 free lines.
- Tests: `tools/round458.test.js`; updated `tools/check.js`, `package.json` (check script, `test:round458` and `agent` scripts), version pins in round427–457, `src/README.md` fragment table, `tools/readme.test.js`, `tools/check-readme-cli.js`, `docs/PANEL-MAP.md` and `SHA256SUMS.txt`.

## 4.57.0 — 2026-12-29

- **Shared game turn**: quests on one game share one stand-in and Discord credits them in turns. A quest is marked waiting while another quest on the same app got credit after its last credit (or activation) and still needs progress. A waiting quest skips the 3 minute stall close and gets a fresh 3 minute turn clock when the other quest stops. Its card says `waiting turn` instead of an ETA, and the render signature follows the waiting state.
- **25 minute credit limit**: `GAME_CREDIT_MS = 1500000` counts from the last credit (or activation). A quest with no credit for 25 minutes is marked skipped, its stand-in is released and the log says `no progress from Discord for <name> in 25 min · skipped`. The pre-pass records every fresh credit before the stall checks, so a quest that just got credit counts as the current turn.
- **Auto claim pacing**: the auto claim in `render()` uses `queueClaim`, and `queueClaim` returns the claim promise, so ready quests claim through the same 2.5 to 6.5 second action gap as joins and manual claims.
- **Game data re-announce**: when game data changes the stand-in name, exe name or exe path and is a known game, `activateGame` sends `RUNNING_GAMES_CHANGE` with empty `added` and `removed` lists again. Unknown data (no exe) and cached data that changes nothing send no extra event.
- Tests: `tools/round457.test.js`; updated `tools/check.js`, `package.json` (check script and `test:round457`), version pins in round427–456.

## 4.56.0 — 2026-12-29

- **Enrolment block joins**: while Discord blocks new enrolments, Start and the pulse skip new joins and log `<N> quests waiting for Discord to accept new quests again` once. A queued join is dropped by the guard, and a blocked card's pill title reads `Waiting for Discord to accept new quests`. When the block lifts, the pulse logs `Discord accepts new quests again · joining waiting quests` and joins the waiting selected quests. Ticking a card queues its join again, and a join that gives up after 2 retries keeps its seen mark and says `tick it to try again`, so the pulse no longer adopts it in a loop.
- **Refresh merge**: `mergeRefresh` merges each fresh quest row over the old one, so a refresh keeps the old config when a DOM row has none and merges progress, join time and completion time. A DOM-only refresh keeps old live rows; a store refresh drops rows the store no longer lists. Start, the pulse, the video lane and the activity beat use it.
- **Shared game re-announce**: when a second quest joins a live game stand-in, the panel sends `RUNNING_GAMES_CHANGE` again with empty `added` and `removed` lists, the way the Discord client does. Details also repaint when game data arrives, so the missing exe note shows without another action.
- **Claim before Start**: a manual claim on a stopped panel logs `press Start first · claims run while the panel is started` and marks nothing failed. An activity beat repaints its card as each heartbeat reply moves progress, before the terminal beat; a reply that completes the quest repaints when the terminal beat ends.
- **Game data retry**: a game with no listed exe is cached for five minutes (`GAME_DATA_RETRY_MS`), then read again, so a later `/games` row with a real exe is picked up. A known game stays cached.
- Tests: `tools/round456.test.js`; updated `tools/check.js`, `package.json` (check script and `test:round456`), version pins in round427–455.

## 4.55.0 — 2026-12-29

- **Game data from `/games`**: Discord's `/applications/public` endpoint stopped carrying game executables in December 2026. `loadGameData` now asks `GET /games?game_ids=<id>` first (the request the Discord client makes), then falls back to `/applications/public?application_ids=<id>`. The web fallback tries `/api/v9` and `/api/v10` for both paths. A row with a Windows exe wins; a row without one still gives the name and icon.
- **Game icon hash**: `gameDataFrom` reads `icon_hash` (and `iconHash`) from the `/games` reply as well as the old `icon` field, so the stand-in keeps the game icon.
- **Game ETA only while live**: a game quest that waits for a lane slot or is not selected shows no `~N min left` ETA. A live game quest and a selected video quest keep their ETA.
- Tests: `tools/round455.test.js`; updated `tools/round437.test.js`, `tools/round444.test.js`, `tools/round445.test.js`, `tools/check.js`, `package.json` (check script and `test:round455`), version pins in round427–454.

## 4.54.0 — 2026-12-23

- **Placeholder names**: `labelText` drops `PLACEHOLDER` from quest, app, game, publisher, task and reward names. A quest with a placeholder name falls back to the game title, a real app name or its id. Details skip placeholder app, game and publisher names.
- **Test task title**: a task title that starts with `[` (like `[Prod] Full-moon`) is skipped, so details show the real task description instead.
- **Nitro trial day count**: a Nitro trial reward without a name uses its `quantity` field (`3 days of Nitro`).
- **Reward image in details**: an open details box shows the reward image from the Discord CDN when the reward has an image asset. A placeholder, video or bad path adds no image, and a broken image is removed.
- **UI/UX pass**: Simple is truly simple: it hides the disabled Stop button, the pin and hide chips and empty closing, ready and next lines. Advanced keeps every control and stat, with a full-width search box, card-like More stats and time budget blocks, and a compact tools row. The header, cards, details box, empty state, dialogs and history rows share one look. A ready claim pill is filled gold, a checked box gets a soft ring, and the header actions, Advanced tools and footer have named roles. New renders cover Advanced, light, details, setup check, prefs, history, empty and mobile Advanced.
- Tests: `tools/round453.test.js` and `tools/round454.test.js`.

## 4.53.0 — 2026-12-23

- **Theme game icon**: `questIcon` picks `game_tile_light` in the light theme and `game_tile_dark` in the dark and rgb themes, then falls back to `game_tile` and the other tile. The theme button re-renders the cards so the icon swaps at once.
- **Reward code claim platform**: a reward code claim picks platform `0` when the list has cross-platform, else `4` (PC) when the list has PC, else the first valid platform. Old `reward_code_platforms` lists are read too. An in-game reward keeps the first configured platform, and other rewards stay cross-platform.
- **Co-sponsor**: details add `co-sponsor <name>` from `cosponsor_metadata`. When a reward has no steps and no link, `redeemText` uses the co-sponsor redemption steps.
- **Reward filter**: the reward filter cycles `all`, `orbs`, `code`, `collectible`, `nitro`, `ingame` and `other`. A reward code, collectible, Nitro trial and in-game reward each have their own filter, and the empty view names the active filter.
- Tests: `tools/round452.test.js`.

## 4.52.0 — 2026-12-23

- **Game icon on the card**: a quest with `assets.game_tile` (or the dark or light tile) shows the game image from the Discord CDN. A placeholder or bad path keeps the plain icon, and a broken image is removed.
- **Reward facts in details**: a reward with `approximate_count` adds `limited ~300,000`, a tiered reward adds `tiered · 2 tiers`, and a claimed tier adds `claimed tier 2`.
- **Mobile activity note**: a quest with feature 36 (`MOBILE_ACTIVITY_QUEST`) says `finish in the Discord mobile app` and its pill title says `Needs the mobile app`.
- **Nitro credit Orb goal**: the Orb goal ladder adds `2800` with the `Nitro credit` note and the title `Nitro credit costs 2,800 Orbs`.
- **Old redemption steps**: `redeemText` reads `config.messages.reward_redemption_instructions_by_platform` when the reward messages have no steps.
- Tests: `tools/round451.test.js`.

## 4.51.0 — 2026-12-23

- **CTA link chip**: a manual quest card has a `link` chip that copies its CTA link and logs `cta link copied for <name>`. A supported quest has no link chip. The chip works with click, Enter and Space.
- **Quest brand dot**: a quest with `colors.primary` shows a small brand dot next to its name; a missing or bad color adds no dot.
- **Equal Nitro suffix**: a Nitro amount equal to the base amount adds no `with Nitro` suffix on the card or in details.
- **Already claimed error code**: a `260010` reply is read from `err.code` too, not only `err.body.code`.
- Tests: `tools/round450.test.js`.

## 4.50.0 — 2026-12-23

- **Claims follow Discord's reward modal**: `claimBody` picks the reward modal kind from the reward list (Nitro trial, collectible, in-game, Orbs, reward code). A reward code claims from the reward modal (`location: 25`), an in-game reward claims with the first configured platform, and every other reward claims cross-platform from Quest Home (`location: 11`).
- **Already claimed and nested replies**: a `260010` already-claimed reply counts as done, logs `already claimed <name>` and is not retried. `claimOutcome` reads a nested `user_status`, `userStatus`, `quest_user_status` or `questUserStatus` claimed time.
- **CTA subtitle and old quest fields**: details add the CTA subtitle (`cta: Get Tickets · In Theatres Christmas Day · https://...`), an old quest shows its `get_game_link` and `application_name`, and `reward_code_platforms` fills the platform list.
- **Tiered Orbs keep base and Nitro apart**: `orbsOf` uses the base tier amount, and `orbPair` picks the higher Nitro amount when two tiers share the same base.
- Tests: `tools/round449.test.js`.

## 4.49.0 — 2026-12-23

- **Reward expiry notes the Nitro perk**: `rewardExpiryText` shows `reward expires <date>` and adds `Nitro keeps it` for a premium permanent reward, `Nitro until <date>` for a premium extension with a date, or `Nitro lasts longer` for a premium extension without a date. It reads snake_case and camelCase fields.
- **Manual quests show their CTA link**: details add `cta: <label> · <link>` for a quest the script cannot drive, such as a movie activity, console quest or mobile quest. A supported quest adds no CTA link.
- **Old reward tag reads as a reward code**: a reward with `tag: 1` and no `type` now reads as a reward code, so the card names it and a claim fetches its code.
- Tests: `tools/round448.test.js`.

## 4.48.0 — 2026-12-23

- **Redemption steps follow the code platform**: `redeemText` now picks the instruction for the reward code platform (`Xbox`, `PlayStation`, `Switch`, `PC`) first, then the cross-platform step. When the quest has no cross-platform step and the code platform is unknown, it lists the platforms the reward works on (`redeem on Xbox, PlayStation, PC`) instead of showing one wrong platform. Single-star markdown is cleaned too.
- **Nitro total in the footer and Orbs bar**: the count line and the Orbs bar show the total with Nitro when any quest pays a Nitro bonus (`300 Orbs · 340 with Nitro`). `nitroTotalOf` adds the premium amount for each reward and the top tier for a tiered quest.
- **Manual quests say why**: details and the pill title now explain a game with no app id (`no app id · finish by hand`) and an activity with no voice key (`join a voice channel first`).
- **New quest note counts the rest**: a note for more than one new quest adds `+N more`, and a hidden or opted-out new quest sends no note.
- Tests: `tools/round447.test.js`.

## 4.47.0 — 2026-12-23

- **Reward redemption help**: details now show `redeem: <how>` from `redemption_instructions_by_platform` and `redeem at <link>` from `redemption_link`. Placeholder and default text is skipped, markdown links are cleaned, long text is cut, and a `{reward_code}` link takes the stored code.
- **Reward code platform and tier**: `fetchRewardCode` keeps the `platform` and `tier` from the reward code reply, and details show `code <code> · Xbox · tier 2` (or `PlayStation`, `Switch`, `PC`). An account switch clears the code and its platform.
- **New quest notification**: the first list takes a quiet baseline. A new unclaimed quest sends one desktop notification with its name, reward and end time (`New quest` or `N new quests`). A claimed quest sends no note, a new quest that is already ready sends only the ready note, notifications off still moves the baseline, and an account switch takes a fresh baseline.
- **Missing exe note**: a game with no Windows exe in Discord's public application list is marked unknown. The log says `no exe listed for <name> · Discord may need the real game`, and details show `no exe listed · Discord may need the real game`.
- Tests: `tools/round446.test.js`.

## 4.46.0 — 2026-12-23

- **Public quest config for page quests**: quests read from the Quests page DOM had only a title and a card. The panel now reads `GET /api/v9/quests/<id>` and then `/api/v10/quests/<id>` with no cookies, caches the reply and fills the real name, task target, base Orbs, Nitro Orbs, claim deadline and end date. It fills up to 20 quests in small batches, retries after a failed read, and runs on load and on the pulse.
- **Activity pills tell the truth**: a done activity shows `DONE` even when it is blocked, a done unclaimed activity shows `CLAIM`, and a beating activity shows `RUNNING`. Only a joined activity beats: a paused or unjoined activity sends no heartbeat. The beat paints the card when it starts and when it ends.
- **Paced actions wait for the last request**: the join and claim queue now waits for the last request to finish before it starts the gap timer. Stop bumps the queue generation and clears the busy flag, so a stopped queue cannot run later.
- **Claim history keeps the real time**: a claim reply with `claimed_at` stores that time in history, and a fresh status with `claimedAt` wins over the local clock. Claimed rows without `claimed_at` use the quest end date. `claimOutcome` returns the claimed time.
- **Reply status merges progress keys**: enroll, video-progress and heartbeat replies merge each progress key instead of replacing the whole progress map, so an OR quest keeps the best progress from another key.
- **Game data retries after a failed read**: a failed or empty game data read clears the cache, so the next try asks again. The web fallback tries `/api/v9` and then `/api/v10`.
- **Balance falls back to v9**: `refreshBalance` tries the client API, then `/api/v10` and then `/api/v9` with cookies, and logs `balance unavailable` with the reason.
- **Start stops with a clear line without the client API**: with no client API the run logs `no client API · cannot send progress · reload the page or use the desktop app` and stops instead of doing nothing.
- **Setup check counts API quests**: the setup check counts quests loaded from the client API, so it no longer asks for the Quests page when the API works. The stream key is set on mount and cleared on Stop.
- Tests: `tools/round445.test.js`.

## 4.45.0 — 2026-12-23

- **Footer account gates**: the footer passed the quest store to `suspendedUntil` instead of the modules, so a store suspension never showed there. It now shows `QUEST ACCESS SUSPENDED` for a store or API suspension and `ENROLMENT BLOCKED` for an enrolment block, and the count title names the date.
- **Web history sync**: the history dialog `sync` button now works without the client API. It reads `/api/v9` and then `/api/v10` `/quests/@me/claimed` with cookies and no cache. With no client API and no web session it keeps the old clear log line.
- **Web reward codes**: `fetchRewardCode` and `afterClaimCode` now work without the client API. A claimed reward-code quest reads `/api/v9` and then `/api/v10` `/quests/<id>/reward-code` with cookies, and a claim reply with no code fetches the code right away. The old log lines stay for the client API and empty-code paths.
- **Web game data**: `loadGameData` now falls back to `/api/v9` and `/api/v10` `/applications/public?application_ids=<id>` when the client API is missing or fails, so the web userscript gets the real game name and exe.
- **Plan claim deadline**: `copy plan` now adds `claim by 2h` or `claim window ended` to ready quests.
- Tests: `tools/round444.test.js`.

## 4.44.0 — 2026-12-23

- **OR task progress**: a quest with more than one task key and `join_operator: "or"` reads the best progress across its task keys. The card, percent, ETA, filters and video clock show the real amount when Discord credits another key, such as mobile video or console play. An `and` quest keeps the chosen task value.
- **Reply status merge**: enroll, video-progress and heartbeat replies merge the returned quest user status. A join reply keeps the server join time and progress; a heartbeat reply updates progress and completion at once. A completed activity stops beating and sends the terminal beat.
- **API state reset**: a fresh `GET /quests/@me` clears an old enrolment block, suspension or excluded count when the fields are gone. Start clears the old API state before the suspension check, and an account switch clears the old API state, retry state and stream key.
- **Web claimed history**: when the client API is missing or fails, `GET /quests/@me/claimed` is read from `/api/v9` or `/api/v10` with the session cookies. The web userscript now syncs claimed history too.
- **Claim deadline on ready cards**: a completed unclaimed quest with `rewards_expire_at` shows `claim by 2h` or `claim window ended` on the card meta line.
- **Game quests show RUNNING**: an active game or stream quest on the game lane shows the `RUNNING` pill and the live card style, and counts as running in the chart.
- Tests: `tools/round443.test.js`.

## 4.43.0 — 2026-12-23

- **Progress maps and live video replies**: quest progress is read from a `Map` or a plain object, so the card, percent, ETA, filters and video clock show the real amount on every Discord build. Activity heartbeats write to either shape too. A video progress reply is a quest user status: the tick merges it at once, so the card, progress bar, percent, ETA and stall check update without waiting for the next pulse. A reply without a status keeps the old behavior.
- **Desktop video and console keys**: when a quest offers desktop and mobile video tasks, `WATCH_VIDEO` wins even if the task map puts the mobile key first. A quest with both `PLAY_ON_XBOX` and `PLAY_ON_PLAYSTATION` is a console quest, not a desktop game: the checkbox stays off and the pill tooltip and task note say `Needs a linked Xbox or PlayStation` / `link your Xbox or PlayStation account`. A single console key keeps the Xbox or PlayStation wording.
- **Fresh cards**: the render signature includes the task name and title, join date, start date, claim-by date and end time text. A renamed quest, a new join, a new start date, a new claim-by date or a ticking end time repaints on the next render.
- **Claimed Orbs in history sync**: `GET /quests/@me/claimed` uses `orb_quantity_claimed` when Discord sends it and the reward amount when the field is missing. History, today Orbs, streak and the session summary now carry the real claimed amount.
- **Account switch cleanup**: an account switch clears the old cached balance, reward codes, ready alert state, expiring alert state, session line and balance ownership. While the currency store may still carry the old account's number, the footer shows `balance —` and a manual refresh reads `/users/@me/virtual-currency/balance` for the new account. A store value that matches the fresh read is trusted again.
- **Reward dates and reward search**: details show `reward expires <date>` from reward `expires_at` and `code expires <date>` from `reward_code_expires_at` when present. The name filter also matches the reward name.
- **Docs**: `docs/ROUND73.md` lists the round 10 research sources (Orion v4.11.x code and changelog, Discord Userdoccers quests docs, the 1,421-quest public scan, QuestFlow, QuestUI, phoenix-quest-completer, Light, Playmark and the Multi-Quests and Video Quests press releases) and the safety notes.
- Tests: `tools/round442.test.js` (Map progress, video reply merge, console pair, desktop video key, render signature, claimed Orbs, account switch, reward and code expiry, reward search, source pins), wired into `npm run check`.

## 4.42.0 — 2026-12-23

- **Claim reply checks**: a claim reply is read before the reward counts. A reply with `claimed_at` set counts, and a non-empty `errors` list is logged as `claim for <name> had a reward error: <message>`. A reply with `claimed_at: null` or errors and no claim does not count: the panel retries once, then saves the claim as failed and keeps the `CLAIM` pill. A claimed or recovered quest gets its `claimedAt` at once so the count, card and history update right away. Discord's `Unknown Message` (code 10008) refusal logs `press CLAIM on the card or claim it in Discord`, and after a failed claim the panel reads the quest store once more: if the store shows `claimedAt`, the claim counts as done.
- **Ready to claim pill**: a completed quest with no claim shows the `CLAIM` pill and a click claims it. A claimed quest never shows `CLAIM`, even when the journal held a failed entry, and a claimed quest clears that entry. The render signature includes `claimedAt`.
- **Join captcha and join-first game lane**: a join that Discord answers with a captcha (`captcha_key` or `captcha_sitekey`) is named and not retried (`join needs the captcha for <name> · join it in the Discord Quests tab`). A good join marks the quest joined at once, and the game lane waits for the join before it starts a stand-in. Stop now clears the stand-in table so Start in the same page announces the stand-in again.
- **Hide activity toggle**: new opt-in `hide activity` control in the Advanced footer tools. It flips Discord's `status.showCurrentGame` setting off while a stand-in game is alive and puts it back when the last stand-in closes, on Stop and on `pagehide`. A restore marker puts the setting back after a crash or reload. With no user settings module it skips with `hide activity needs the Discord desktop settings · skipped`. The pref travels with prefs export and import.
- **Search and details**: the name filter also matches `game_title`, `game_publisher` and the task title and description. Details show `by <game_publisher>` when it adds something new.
- **Docs**: `docs/ROUND72.md` lists the round 9 research sources (Orion `claimed_at` check and hide activity adapter, Discord Userdoccers claim-reward reply fields, the 1,421-quest public scan, Plyxen/discord-quests, QuestFlow, phoenix-quest-completer, Playmark and the Activity Sharing FAQ) and the safety notes.
- Tests: `tools/round441.test.js` (claim reply checks, Unknown Message recovery, ready pill, join captcha, join-first game lane, Stop and Start stand-in, name filter, publisher, hide activity, source pins), wired into `npm run check`.

## 4.41.0 — 2026-12-23

- **Vencord and largest webpack runtime**: the module scan now picks the webpack runtime with the largest module cache, because Discord ships a small Sentry runtime beside the real one. When `webpackChunkdiscord_app` is missing or empty, it falls back to `window.Vencord.Webpack` (`cache` or `wreq.c`). `diagnose` logs `diagnose: modules native`, `vencord` or `none`, and with no modules it names Discord Phoenix (`Discord Phoenix has no webpack · use the Electron client or the web userscript`).
- **Claim captcha**: a claim that Discord answers with `captcha_key` or `captcha_sitekey` is not retried. The panel logs `claim needs the captcha for <name> · claim it in the Discord Quests tab` and keeps the `CLAIM` pill.
- **Game stall watchdog**: Discord beats a running game quest every 60 s. If a game quest shows no progress for 3 minutes, the panel closes its stand-in, marks the quest skipped for the run and logs `no progress from Discord for <name> · game closed`. A shared stand-in stays while another quest on the same game still wants it. A skipped card pill tooltip says `This quest is skipped for now`.
- **Game title in details**: details show `game <game_title>` from `config.messages.game_title` (or `gameTitle`) when it adds something: a video quest with app `Discord` shows the game name instead of `app Discord`, a test app name like `[Prod] Full-moon` is hidden, and a game title that matches the app or quest name is not repeated.
- **Docs**: `docs/ROUND71.md` lists the round 8 research sources (Orion issues #113 to #118 and README v4.11.7, Orion userscript Vencord fallback and captcha handling, QuestUI v1.6.2, Discord Update December 22 2026 Phoenix rollout, Discord Userdoccers captcha handling and quests docs, the refreshed public quest dataset scan of 1,423 quests, the Discord Quests FAQ and the Reddit suspension megathread) and the safety notes.
- Tests: `tools/round440.test.js` (module scan, Vencord fallback, diagnose source, claim captcha, game stall, game title, source pins), wired into `npm run check`.

## 4.40.0 — 2026-12-23

- **Reward code on claim**: when `POST /quests/<id>/claim-reward` returns a code (`code`, `claim_code`, `redemption_code` or `reward_code`), the panel stores it, logs `reward code for <name>: <code>` and copies it to the clipboard. When the claim reply has no code and the quest pays a reward code, the panel reads `GET /quests/<id>/reward-code` right away. The `code` chip and details show the code without a second click.
- **Video title in details**: a video quest shows its video title from `task.messages.video_title` or `config.video_metadata.messages.video_title`, so details name the video to watch.
- **History sync button**: the claim history dialog has a `sync` button. It reads `GET /quests/@me/claimed`, adds missing claimed quests to the local history and logs `history is up to date · N claimed on Discord` or `no claimed quests on Discord` when nothing new arrives. With no client API it logs a clear line.
- **Docs**: `docs/ROUND70.md` lists the round 7 research sources (Orion issues #113 to #118, QuestUI v1.6.1 and claim compat, the Discord Multi-Quests press release, the refreshed public quest dataset scan of 1,423 quests, Discord Userdoccers quests docs) and the safety notes.
- Tests: `tools/round439.test.js` (claim code capture, auto fetch, video title, history sync button, source pins), wired into `npm run check`.

## 4.39.0 — 2026-12-23

- **Claimed history sync**: at Start and on a quest re-read, the panel reads `GET /quests/@me/claimed` and adds any claimed quest missing from the local history with its real claimed time and Orbs. History, today Orbs, streak and the session summary now include quests claimed in the app or on another device. A sync with nothing new logs nothing.
- **API suspension and excluded quests**: `GET /quests/@me` can return `quest_access_suspended_until`, `is_quest_access_suspended` and `excluded_quests`. The panel now reads them: a suspended account stops at Start and mid-run (the later of the store and API dates wins), and the setup check shows an `Excluded quests` row. `Info` logs the excluded count.
- **Start date**: details show `starts <date>` for a quest that has not started yet, and the `SOON` pill names the start date.
- **Shared game log**: when a second quest joins a live stand-in, the log says `same game: <name> · N quests on one stand-in`.
- **Daily cap wording**: the footer line now says `cap 3 (13-17)` instead of `cap 3 (est.)`, because Discord's three-a-day cap applies to ages 13 to 17.
- **Docs**: `docs/ROUND69.md` lists the round 6 research sources (Orion v4.11.x changelog, Discord Userdoccers quests docs, listeningkit and realphamdat `/quests/@me` fields, QuestUI, the public quest dataset scan) and the safety notes.
- Tests: `tools/round438.test.js` (claimed list parsing, history sync, API suspension, excluded quests, start date, shared game log, daily cap text, source pins), wired into `npm run check`.

## 4.38.0 — 2026-12-23

- **Real game data**: before a game stand-in starts, the panel reads the public application list (`GET /applications/public?application_ids=<id>`) and uses the real game name, icon, exe name, exe path and command line. The exe picker skips test builds and launchers, prefers a bare exe and does not double a rooted folder. When the client API is missing or the read fails, the old name-based stand-in is used.
- **Reward codes**: a claimed reward-code quest gets a `code` chip on the card. A click reads `GET /quests/<id>/reward-code`, shows `code <value>` in details, logs the code and copies it to the clipboard. A second click copies it again without a new request. Missing API, empty code, failed read and unclaimed quests each log a clear line.
- **Sealed blob fix**: the enroll body now reads `traffic_metadata_sealed` as well as `trafficMetadataSealed`, and falls back to the quest store when the list row has no blob. `questList` copies the snake_case blob to the camelCase field.
- **Enrolment block from the API**: `GET /quests/@me` can return `quest_enrollment_blocked_until`. The panel now reads it, takes the later of the store and API dates, and the setup check shows it.
- **Shared game stand-in**: two quests on the same application share one stand-in and one lane slot. The lane shows `Game 1/1 · 2 quests` when a game has more than one active quest. The stand-in stays while any quest still wants it and is removed once when the last one leaves.
- **Docs**: `docs/ROUND68.md` lists the round 5 research sources (cmxau how-it-works, Orion tasks and quest config, Reddit megathread snippets, Discord Userdoccers quests docs, QuestUI, the public quest dataset scan and other quest tools) and the safety notes.
- Tests: `tools/round437.test.js` (exe picker, game data, stand-in update, prefetch, fallback, shared stand-in, lane limit, sealed blob shapes, enroll body, API block, reward code fetch and copy, source pins), wired into `npm run check`.

## 4.37.0 — 2026-12-22

- **Nitro bonus Orbs**: cards and details show the base reward and the Nitro amount when Discord sends both, such as `200 Orbs · 240 with Nitro`. The base amount stays the sort, filter and goal number.
- **Non-Orb rewards**: cards and details now name collectibles, reward codes, in-game items and Nitro trials, such as `collectible: Goose Thug`. Before, these quests showed no reward on the card and `no Orbs` in details.
- **Claim window**: details show `claim by <date>` from `rewards_expire_at`, so a finished quest with a reward waiting has a clear deadline.
- **Claimed Orbs**: the claim history uses `orbQuantityClaimed` when Discord reports it, so a Nitro user sees the real amount in history, today Orbs and the session summary.
- **Tiered rewards**: a tiered quest (`assignment_method: 2`) shows the top tier instead of adding every tier.
- **Task names**: `PLAY_ON_MOBILE` is a manual mobile quest, not a desktop game. Stream quests say `Needs Go Live with a friend`. Console quests name Xbox or PlayStation. Achievements name the activity, the game or the app. An unknown key with an event or a title is credited by the app, not faked as a desktop game. Details show the task title, the task description and a link note when Discord sends `account_link_instructions`.
- **Paced joins and claims**: joins and auto-claims go out one at a time with a random 2.5 to 6.5 second gap. At Start, the quest that ends first is joined first. `claim all` waits the same gap between claims. Stop clears the queue. A manual single claim stays immediate.
- **Setup check**: two new rows show the enrolment block date and the quest access state.
- **Docs**: `docs/ROUND67.md` lists the research sources (Discord Quests FAQ, Discord Userdoccers quests docs, a scan of 1,419 public quests, Masterain98 issue #237, Orion issue #59, QuestUI, the Orbs FAQ and other quest tools) and the safety notes.
- Tests: `tools/round436.test.js` (reward info, Nitro Orbs, claim window, claimed Orbs, task types, pill titles, details, action gap, join and claim pacing, Stop clears the queue, setup check rows, source pins), wired into `npm run check`.

## 4.36.0 — 2026-12-22

- **Panel look pass**: the Quest Log skin is cleaner and easier to read. Cards are rounded boxes with a 1 px border and a 3 px state rail. Live, ready and claimed cards get a soft tint. Status pills are round. The progress bar is 6 px tall. The checkbox is drawn by the panel, so it matches the theme.
- **Header**: the title is a little tighter. The version and deadline are round chips. Start has a play mark and Stop has a stop mark. Buttons lift on hover and press down on click.
- **Chart (Advanced)**: the Next up card has a quiet Show button. The four state tiles have a colour edge that matches the bar. Filter chips are round. The name box has a search mark. More stats has a chevron.
- **Simple mode**: Simple is now truly basic. Copy and Info (debug tools) and the extra footer stats (time left, history, today Orbs, streak, Orbs open, queue line, balance) are hidden until Advanced. The header toggle and the saved choice stay the same.
- **States**: loading and error lines in the footer get a small dot. A Focus jump draws a short ring around the card. Cards brighten on hover. Reduce motion turns every animation off.
- **Docs**: `docs/UI.md` lists the new tokens, type and states, plus the design sources (Linear, Atlassian elevation, Dribbble dark dashboards, task row notes). `docs/VERIFY.md` has the look pass steps.
- Tests: the UI gates stay green (`panel-theme`, `panel-layout`, `ui-pass`, `panel-style`, `panel-shot`, `panel-rgb-check`). Renders in `docs/renders/` and `docs/screenshots/` are fresh.

## 4.35.0 — 2026-12-22

- **Quest read fix**: Discord's i18n message modules export a Proxy that answers every property with a function, so the shape checks matched it and the panel read 0 quests (`could not read quests · retry`). The module scan now only accepts plain objects, so the real REST client and quest store are found again.
- **Suspension stops the run at once**: the panel now checks `questAccessSuspendedUntil` and `isQuestAccessSuspended` on every pulse, video tick, activity beat, game pump and enrol. If Discord suspends quest access mid-run, the run stops and the log says the date. Before, only Start checked it, so a flagged account kept sending heartbeats.
- **Game session tail**: a finished game quest keeps its stand-in process for a random 48 to 120 seconds (40% to 100% of two minutes) before it is released. Real play overshoots, and closing the process on the exact second the quest completes is a pattern. Stop releases it at once; a quest paused, hidden or unticked before it finishes gets no tail.
- **Accepted flag**: the game lane reads Discord's own `QuestStore.isProgressingOnDesktop(questId)` flag when the client has it and shows `1/1 accepted` or `0/1 accepted` beside the lane count. `Info` prints the same flag. Older builds without the method show no count.
- **Game lane log**: the log now says `game started: <name>`, `done · keeping the game open for Ns` and `game closed`.
- **Docs**: `docs/ROUND66.md` lists the research sources (Discord Quests FAQ, Discord Userdoccers quests docs, the Orion README and issue #59, Discord Quest Phantom) and the safety notes. The README has a short note about Discord's 2026 quest automation enforcement.
- Tests: `tools/round435.test.js` (tail range, accepted flag, suspension stop in the beat and game pump, tail hold and release, Stop release, pause release, source pins), wired into `npm run check`.

## 4.34.0 — 2026-12-22

- **Real voice stream key**: the activity heartbeat now reads the voice channel the user is in (`SelectedChannelStore.getVoiceChannelId()`). A guild voice channel builds `guild:<guild>:<channel>:<user>`, a DM call builds `call:<channel>:<user>`, and with no call it falls back to the first DM and then the first guild voice channel. The module is found by shape, so the mangled key does not matter.
- **Safer REST client detection**: the fallback only accepts a module with `get`, `post`, `put`, `patch` and `del` (the real Discord REST client). A module with only `get` and `post` (an analytics wrapper) is ignored. The known `Bo` and `tn` keys still work.
- **Quest id validation**: quest ids from the store, the API and the page DOM must be letters, digits, `_` or `-` (at most 64 chars). A quote, slash or space never enters the list. The attribute escaper stays in place.
- **Prefs export**: the `dqc-prefs` snapshot no longer carries the account id.
- **Paste budget room**: multi-line blocks were compacted to match the long-line style. The build keeps 126 free lines under the 1,300-line wall, and `tools/build.test.js` fails if fewer than 25 free lines are left.
- Tests: `tools/round434.test.js` (voice key, DM call key, guild lookup fallback, beat key, REST shape, module scan, quest id validation, prefs export, budget headroom and source pins), wired into `npm run check`.

## 4.33.0 — 2026-12-22

- **Orb balance in the footer**: `balance N orbs` reads the account balance from Discord's `VirtualCurrencyStore` (`getCurrentBalance()` or `balance`) and falls back to one read-only `GET /users/@me/virtual-currency/balance` through the client API module or same-origin fetch. The account is checked before and after the request, a changed account discards the answer, and a bad or missing number reads `balance —`. A click reads it again; a claim refreshes it when a balance was already read. Nothing spends or redeems Orbs.
- **Desktop notifications**: `notify off` in the footer tools turns into `notify on` after the browser grants permission. One system notification shows for a new ready quest (name and Orbs), for a quest that ends inside 24 hours, and when every quest is done and the run waits. Missing, denied or throwing Notification APIs stay silent and log why. The toggle is saved under `dqc-notify` and travels in the prefs snapshot.
- **Claim history dialog**: `history` in the footer tools opens the local claim history for this account, newest first, with date, time, name and Orbs. `copy history` copies plain text; `clear history` turns red after the first click and clears on the second click within five seconds. Escape and the close button close the dialog.
- **Name filter matches the app name**: typing a game name finds a quest whose title does not name the game.
- Tests: `tools/round433.test.js` (balance helpers, store and fetch paths, account switch, fail-closed paths, notifications, history dialog, app-name filter, prefs and source pins), wired into `npm run check`.

## 4.32.0 — 2026-12-22

- **Auto-update on GitHub releases**: the panel checks the latest GitHub release, shows `update vX.Y.Z` with a short changelog, and `download & verify` downloads the release asset, checks its SHA-256 digest from the GitHub release API, checks that the script version matches the release tag, and copies the verified script to the clipboard. A missing digest, a mismatch or a version mismatch stops the update and logs the reason. The old raw-branch fallback and the `SHA256SUMS.txt` fallback are gone: the release asset and its API digest are the only source.
- **Tampermonkey updates by itself**: the userscript metadata now has `@updateURL` and `@downloadURL` pointing at `releases/latest/download/discord-quest-completer.user.js`. Tampermonkey checks the release asset and updates the script when `@version` is higher.
- **Launcher update hardening**: the launcher checks the `sha256:` digest format, caps the download size, keeps the old exe as `.old`, and rolls back to the old exe if the new one fails to start or exits with an error right away. `DQC_NO_UPDATE=1` skips the check for smoke tests and CI.
- **Release workflow**: the release job checks that the tag matches `package.json`, runs the Go launcher tests, and checks that all four assets are attached to the release.
- Tests: `tools/round432.test.js` (offline update checks, digest and version fail-closed paths, userscript metadata, checksum file and workflow contract) and `launcher/update_test.go` (download, digest, size cap, swap and rollback with local test servers), wired into `npm run check` and `go test ./...`.

## 4.31.0 — 2026-12-22

- **Quest Log skin**: the panel has a new look. Deep ink surfaces, a teal accent, gold for Orbs and ready rewards, green for claimed quests and red for errors. The title is Georgia serif, the body is the system sans font with tabular numbers, and the log and version chip use a monospace font. The rgb theme keeps the dark base and moves one hue across the accent, frame and title. Reduce motion stops every animation.
- **Fixed header and footer, one scroll area**: the chart, queue, quest list and log now scroll together in `#dqc-scroll`. The header and footer stay in place. Footer stats sit in two columns, and the Advanced tool buttons sit in one row (`#dqc-tools`) that scrolls sideways. The footer is shorter, so the quest list gets more room.
- **Clear states**: a quest ready to claim gets a gold rail, icon, pill and progress bar (`ready` class). A live quest gets a teal rail, a teal tint and a pulsing pill dot. The Start button shows a pulsing dot while a run is live, and the Stop button turns red. The light-theme Stop button contrast is fixed (was 1.26:1, now at least 4.5:1).
- **Accessibility**: header buttons have `aria-label` text, theme and mode labels follow the next choice, the `prefs` control is a native button, and the `qc` chip uses the panel theme tokens in dark, light and rgb. Every control has a visible focus ring.
- **Docs and tests**: new `docs/UI.md` (tokens, type, layout, states, accessibility, sources) and `tools/ui-pass.test.js` (scroll area, footer layout, states, labels, contrast and docs), wired into `npm run check`. `docs/PANEL-MAP.md` and the README are updated. Renders in `docs/renders` and `docs/screenshots` are refreshed; old unused renders are removed.
- **Authors guard**: the owner's GitHub account `ezur <olaesteban9@gmail.com>` is accepted, because GitHub signs squash merges with it. A stranger using one half of that pair still fails.

## 4.30.4 — 2026-12-22

- **Discord Orbs Quest Home**: the Quests page is now `https://discord.com/quest-home` ("Introducing Discord Orbs / Reward Your Play"). Its quest payload is snake_case (`task_config_v2`, `rewards_config`, `orb_quantity`, `messages.quest_name`, `user_status`), and `configOf`, `taskOf`, `orbsOf` and `questList` now read both spellings, so the panel lists the quests again and shows their real progress, state and Orbs instead of `0 quests`.
- **DOM layer**: `domQuests` also reads the new Quest Home cards (`data-list-item-id="quests_<id>"`, `questHomeCard` / `quest-home-card` classes) next to `/quests/<id>` links.
- Tests: `tools/round431.test.js` (snake_case REST envelope, store merge, Orbs and task fields, new DOM selectors, built artifact and version pins), wired into `npm run check`.

## 4.30.3

- New `orbs open` line in the panel footer: the orbs still on the board, meaning the rewards of every quest you have not claimed yet (`openOrbs(quests, orbsOf)` in `src/20-client.js`, painted in `src/40-work.js`). Claimed quests drop out, quests without a reward do not add anything, and junk never turns into a number. The span is `data-orbsleft` with `role="status"`, visible in Simple and Advanced.
- Tests: `tools/round430.test.js` (helper, wiring, artifact and version pins).

## 4.29.0 — 2026-12-21

- **Claim streak in the footer**: a new status span `data-streak` shows `streak N days` for the local days in a row with at least one claimed quest (today or yesterday starts the count; an empty or stale history reads `no claim streak`). New pure helper `claimStreak(list, now)` in `src/20-client.js` reads the local claim history only: no token, no network. Visible in Simple and Advanced.
- Tests: `tools/round429.test.js` (pure helper: empty, junk, single day, yesterday anchor, gap breaks, month edge; panel harness for the footer span; simple-mode CSS; wiring; source and artifact pins), wired into `npm run check`. Paste build stays at 1300 lines.

## 4.28.0 — 2026-12-21

- **Update notice stays current**: `checkUpdate()` now returns its result, stamps `state.updateCheckedAt`, and hides the link, the popover and any armed release when the answer is offline, equal or older. The panel re-checks on `visibilitychange` and on window `focus` when the last check is five minutes old, so a release published while the panel is open appears without pasting again.
- **Download fails closed**: `applyUpdate()` refuses to apply without a SHA-256 row for the user script (`update checksum missing · not applied`) and when no source matches the sum (`update checksum mismatch · not applied · try the release page`); the old unchecked path is gone. A verified file still runs in place, so settings, history and the queue stay.
- Tests: `tools/round428.test.js` (offline/equal/older hidden, newer link and three-line changelog, hide again when up to date, missing sum, mismatched hash, verified apply; source and artifact pins), wired into `npm run check`. Paste build stays at 1300 lines.

## 4.27.0 — 2026-12-21

- **Orbs today** in the footer: a new status span names the quests claimed today (local day) and the orbs they paid, read from the local claim history only: `today 2 quests · 1,500 orbs` or `today: 0 orbs`. New pure helper `todayOrbs(list, now)` in `src/20-client.js`; painted next to the history line in `src/40-work.js`; `data-orbs` carries the number for styling and tests. No token, no network.
- Tests: `tools/round427.test.js` (pure helper: empty, yesterday, thousands, singular, junk; panel harness for the footer span; wiring), wired into `npm run check`. Paste build stays at 1300 lines.

## 4.26.0 — 2026-12-21

- **Copy debug** in the footer: one click (or Enter) copies a plain-text block for a bug report — version, page, mode, theme, density, pace, run state, quest counts by lane, lanes in use, read state, journal counts and the last 20 log lines. New `api.debugText()`; the block never contains token, cookie or Authorization fields. The footer copy logs `Debug info copied to the clipboard: v4.26.0 · N log lines`.
- Tests: `tools/round426.test.js` (pure debug block, clipboard copy, keyboard Enter, 20-line cap and no private fields), wired into `npm run check`. Paste build stays at 1300 lines.

## 4.25.0 — 2026-12-20

- Session summary: Start stamps the run clock (`state.runAt`) and clears the previous line; Stop computes `sessionSummary(startedAt, now, histLoad(), journal)` and, when the run claimed or failed something, logs `session · 2 claimed · 15 Orbs · 4m` (also `1 failed`, `nothing claimed`, thousands commas) and keeps it in `state.lastSession`. `copy summary` appends `last session · …` while a finished session is in memory.
- Claims and Orbs come from the local claim history inside the window; failed claims come from the journal; skipped entries and claims outside the window are ignored; a run that did nothing logs no summary line.
- Tests: `tools/round425.test.js` (the pure function in a VM, the panel harness for `copy summary`, and wiring checks), wired into `npm run check`. Paste build stays at 1300 lines.

## 4.24.0 — 2026-12-20

- Coverage gate fixed: `tools/chromium.js` reads its browser cache from `DQC_PLAYWRIGHT_CACHE` (or `LOCALAPPDATA` / home) and takes an explicit env in `findChromium` and `launchOptions`, so `tools/chromium.test.js` covers every lookup path with temp folders and dummy exe names (100% lines and functions, no browser needed). The 4.23.0 log showed `chromium.js` at 76.32% lines and 50% functions on CI, which is what failed the 97% function floor.
- `npm run test:coverage` now runs `tools/coverage.js`: same floors (97% lines, 76% branches, 97% functions), same test set, and any helper file a local launcher preloads through `NODE_OPTIONS` is excluded by absolute path (Node matches `--test-coverage-exclude` against full paths, so the earlier `**/node-loopback.cjs` glob did nothing).
- `node tools/chromium.test.js` added to `npm run check`.


## 4.23.0 — 2026-12-20

- Auto start on the quest page: when the panel is pasted on `/quest-home` (or `/quests...`) it waits for the client modules and starts the run by itself — no Start click — logging `quest page open · starting automatically`; it retries up to 20 times (1.5 s apart) and then says `quest page open but the client is not ready · press Start`. It never starts on other pages.
- Route changes into a quest page start the same way; leaving the page closes the panel and resets the auto start.
- Completed quests and Orbs tiers are still claimed by the run as soon as they complete; `could not read quests · retry` is a real retry button; a real empty read says `no quests on this account`.
- Playwright checks find an installed Chromium through `tools/chromium.js` (`DQC_CHROMIUM`, newest `ms-playwright` build, then Playwright default), so `npm run check` passes when Playwright expects a newer browser build than the one installed.
- Tests: `tools/round423.test.js` and `node tools/smoke.js --auto-start` wired into `npm run check`.

## 4.22.0 — 2026-12-20

- The `could not read quests · retry` footer line is now a real retry button: it gets `role="button"`, `tabindex="0"`, a pointer and amber colour while the read failed; click, Enter or Space call `retryRead()` in `src/50-lanes.js`, which shows `loading quests…`, reads `/quests/@me` again, records the new read state and starts the work lanes when quests arrive.
- A real read with zero quests now says `no quests on this account` with `data-read="empty"` instead of looking like a failure or `0 pending`.
- Tests: `tools/round422.test.js` wired into `npm run check`.

## 4.21.0 — 2026-12-20

- `hide done` toggle beside the other list pruners: hides claimed quests from the visible list, the plan text and the CSV while every count stays on the full list; the button turns `show done`, an empty view names the filter and offers `Show done`, and `r`/reset clears it with the other filters.
- The choice is saved per account under `dqc-hide-done` and included in the prefs export/import snapshot; `prefsData()` defaults it to `0`.
- Tests: `tools/round421.test.js` wired into `npm run check` (toggle, saved choice, per-account isolation, empty reset, filter reset, prefs, source checks); `tools/plan-csv-prefs.test.js` now counts the new scoped pref.

## 4.20.0 — 2026-12-20

- Real `/quests/@me` envelope: `parseQuestsEnvelope()` accepts `{ quests, excluded_quests, quest_enrollment_blocked_until }` (plus `blocked_quests` when present), rejects error bodies and non-object JSON, and `questList()` now reads each quest's top-level `user_status` in addition to `userStatus` and `quest_user_status`, so completed/claimed state from the endpoint is never dropped.
- `apiQuestsState()` tries the api module's `get('/quests/@me')`, then same-origin `fetch('/api/v9/quests/@me')` and `/api/v10/quests/@me` with the page session (`credentials: 'include'`), one 250 ms retry per version on network and 5xx errors, no retry on 4xx, and reports `{ ok, quests, source, error }`.
- Failed reads are no longer shown as `0 pending`: `loadQuests()` records the read state (`questReadInfo()`), and the footer shows `could not read quests · retry` with `data-read="error"` when the endpoint failed and there is no local data, `data-read="ok"` after a real read (even with 0 quests), `data-read="loading"` while waiting.
- Tests: `tools/round420.test.js` (user_status shape, envelope parsing, v9/v10 fallback, 4xx no retry, offline error, failed-read state, UI wiring), wired into `npm run check`; round 419 source assertions updated to the new reader.

## 4.19.0 — 2026-12-20

- Real quest detection on https://discord.com/quest-home: `loadQuests()` always awaits the real `GET /quests/@me` (api module, then same-origin fetch of `/api/v9/quests/@me`) before deciding, merges it over the store and page cards (so `userStatus` is never missing and the panel no longer reads `0 pending` while quests wait), and the footer shows `loading quests…` until that answer arrives instead of `0 pending`.
- `quest_user_status` from the endpoint reads the same as the store: `normStatus()` maps `claimed_at`, `completed_at`, `enrolled_at`, `claimed_tier`, `orb_quantity_claimed` and `assignment_method` to the camelCase names, including the top-level shape of each quest.
- TIERED Orbs quests: `orbsOf()` reads `tiers[].orbQuantity` and shows the top tier instead of zero.
- Tests: `tools/round419.test.js` (shape mapping, quest list from the endpoint envelope, tiered top tier, endpoint-first source checks, loading state), wired into `npm run check`; legacy simple-mode CSS assertions updated for the ready line.

## 4.18.0 — 2026-12-20

- Ready-to-claim line in the footer: `ready to claim: 2 · 150 orbs` counts finished, unclaimed quests and sums their orbs, `ready to claim: none` when nothing waits; `data-ready` status span with `data-ready-count` and `data-ready-orbs`, shown in Simple mode. Pure `readyLine()` in `src/20-client.js` (reuses `orbsOf`), painted with the other footer boxes in `src/40-work.js`.
- Tests: `tools/round418.test.js` wired into `npm run check` (count, orb sum, singular, claimed ignored, empty and junk input, simple-mode CSS hook, footer span, paint call).

## 4.17.0 — 2026-12-20

- Queue lineup line in the footer: `queue N · video a · play b` counts active, unclaimed, supported quests by task type (video 1, play 2, voice 3, game 4 — the three biggest first), `queue empty` when none; `data-helpline` status span with `data-helpline-count`, `data-video-count`, `data-play-count`, shown in Simple mode. Pure `helperLine()` in `src/20-client.js`, updated with the other footer boxes in `src/40-work.js`.
- Tests: `tools/round417.test.js` wired into `npm run check` (helper buckets, labels, empty and junk input, simple-mode CSS hook, footer span order, paint call).

## 4.16.0 — 2026-12-18

- Expiring alert: a quest that ends inside 24 hours raises one notice (`<name> ends in 6h 10m`) in the log, once per quest, and the header deadline turns amber.
- Quest history: claimed quests are kept in a local per-account list and the footer shows `history 12 quests · 3,450 orbs`.
- Auto-claim: a quest that turns ready while the panel is running is claimed by itself once (the claim-all button still works).
- Update check: GitHub API first (CORS safe), raw file on main as fallback; the update note now has `download & verify` which downloads with retry and Range resume, checks SHA-256 against `SHA256SUMS.txt` and applies the new script.
- Tests: `tools/round416.test.js` wired into `npm run check`.

## 4.15.0 — 2026-12-18

- Total time left line in the footer: adds the remaining time of every active quest (for example `time left 1d 4h · 3 quests`). Completed, expired and undated quests stay out; with no active quest the line reads `time left —`. It shares the existing helper line in the build to stay at the 1,300-line wall.
- Tests: `tools/quest-timeleft.test.js` wired into `npm run check`.

## 4.14.0 — 2026-12-18

- Pending vs claimed line in the footer: counts the quests still to claim and the quests already claimed (for example `3 pending · 2 claimed`). It sits next to the next-deadline and closing-soon lines, stays visible in Simple mode and reads the `userStatus.claimedAt` field of every quest.
- Tests: `tools/quest-split.test.js` (11 checks) wired into `npm run check`.

## 4.13.0 — 2026-12-18

- Closing-soon line under the daily counter: counts the active quests that end in the next 24 hours and names the first one (for example `closing soon: 2 end in 6h 10m`), amber under one hour, `closing soon: none` otherwise. It reads the quest expiry field `config.expiresAt` or `expires_at`, the field the Discord quest API sends.
- Tests: `tools/closing-soon.test.js` (17 checks) wired into `npm run check`.

## 4.12.1 — 2026-12-18

- Header fit on narrow panels: below 380 px the header buttons use a tighter gap, padding and 9 px type, so all seven buttons (including the new Simple/Advanced toggle) stay on one row and the header stays under 100 px tall on Linux and Windows font metrics.
- Tests: `tools/panel-layout.test.js` still checks 320, 360, 380, 480 and 640 px; no behaviour change from 4.12.0.

## 4.12.0 — 2026-12-18

- Quest detection in three layers: the Discord quest store is found by shape (`getQuest`, `getQuests`, the block fields) instead of one mangled export key, the quest cards on the page are read as a DOM fallback, and `/api/v9/quests/@me` is the last layer. A quest that misses a field is skipped, not fatal, so one odd entry no longer hides the whole list and the panel stops saying `0 quests`.
- Simple/Advanced toggle in the header: Simple is the default (Start, Stop, status, count and next deadline), Advanced shows the chart, the log, the queue and every footer control; the choice is stored in `dqc-mode` and restored on the next mount. The update link and its changelog popover only show when a newer release really exists; a failed check or an up-to-date version keeps them hidden.
- Tests: `tools/quest-detect.test.js` covers the store, DOM and API layers and the merge; `tools/mode-update.test.js` covers the toggle, persistence and the three update states; `tools/contract.test.js` now checks the lenient read; `tools/panel-layout.test.js` counts the new header button and the header stays under 100 px at 320-640 px. No new network calls beyond the existing release check and the quests endpoint; ToS risk is unchanged.

## 4.11.0 — 2026-12-17

- Next deadline: the footer now shows `next: <quest name> in 2h 10m` for the soonest deadline among the active quests, right after `copy today`; with no dated active quest it reads `next: none`.
- The line comes from a pure `nextDeadlineText(quests, now)` that reuses `expiryRows`, so finished, expired and undated quests never drive it. It rises in with a 180 ms transform and opacity animation, disabled under reduce-motion, and updates in place when the quest list changes.
- Tests: `tools/next-deadline.test.js` covers the soonest choice, short and long form, the none state, a completed or expired soonest, the footer update and the style. No new network calls and no change to pacing, enrollment or claims; ToS risk is unchanged.

## 4.10.0 — 2026-12-17

- Copy today: a footer `copy today` control (click, Enter or Space) and a `copy this plan` link on the Time budget card copy the session plan for the active budget: the order the card shows (nearest deadline first), `[fit]` or `[over]` plus the work time on every quest, the fit/over/late totals, and a plain line when no budget is set or no timed quest is in view.
- The link sits inside the budget card when a budget is on; the plan text comes from the same `budgetPlan()` the card paints, so the list never disagrees with the counts above it.
- Tests: `tools/copy-day.test.js` covers the no-budget text, the 60m order and copy, keyboard Enter, the 30m fit/over marks and the card link. No new network calls and no change to pacing, enrollment or claims; ToS risk is unchanged.

## 4.9.0 — 2026-12-17

- Time budget card: press Enter to select the visible supported quests that fit the active budget and clear the unsupported ones that do not; the choice is saved per account under `dqc-budget-apply` and the log names how many were selected.
- New quest cards rise in with a 160 ms opacity and transform animation, disabled under reduce-motion.
- Tests: `tools/budget-plan.test.js` covers the apply text and the saved flag. No new network calls and no change to pacing, enrollment or claims; ToS risk is unchanged.

## 4.8.0 — 2026-12-16

- Add a footer `budget` control that cycles `off`, `15m`, `30m`, `1h`, `2h` and `4h` for a session time budget, saved per account under `dqc-budget`, included in the `prefs` export/import snapshot, and controlled by click, Enter or Space.
- Add a **Time budget** card after More stats: it plans the visible supported quests by nearest deadline and shortest work, counts how many fit, run over the budget or would finish after their deadline, draws a fit/over bar, and names untimed activities instead of inventing seconds. When off it stays hidden; an invalid saved value falls back to off.
- Tests: new `tools/budget-plan.test.js` covers the cycle ladder, saved fallback, fit/over/late totals, untimed work, hidden quests, the DOM bar and aria labels; `prefs` tests include `dqc-budget`. No new network calls and no change to pacing, enrollment or claims; ToS risk is unchanged. The paste artifact is 1,300 lines at the 1,300-line wall.

## 4.7.0 — 2026-12-16

- Add a footer `copy csv` control that copies only the visible quests as CSV (`name,state,percent,orbs,task,target,expires`) with the active filters applied, quoting cells that hold a comma or quote and reporting the visible count or a clipboard failure.
- Add a footer `prefs` control that opens a `panel prefs` dialog: `copy json` fills and copies a `dqc-prefs` v1 snapshot of the saved settings, lists and global keys (effective defaults included when nothing is saved), and `import` applies a pasted snapshot back to the current account, skipping unknown keys and reporting a short error for bad JSON or a wrong schema. Only local storage is touched; no network calls.
- Tests: new `tools/plan-csv-prefs.test.js` covers CSV rows, quoting, filter narrowing, the defaults in the export, round-trip import and bad input; panel map, layout, build and README gates pass.

## 4.6.0 — 2026-12-16

- Add a per-card `details` button that opens a flat detail line with the requirement (task type and target), application name, Orbs reward, exact expiry time and enrolled/claimed dates read from the client quest data; the button turns `less` and the open ids are saved per account under `dqc-expanded`. A quest without a task config says `no task config` instead of inventing numbers, and a missing date says `no end date` or `not started`.
- Add keyboard shortcuts inside the panel: `/` focuses the quest name box, `a` selects or clears every visible drivable quest, `p` pauses or resumes all, `r` clears every narrowing filter (state, name, type, reward, Orbs floor, auto and fit), `d` cycles density, `t` cycles the dark/light/rgb theme, and `?` or Escape toggles the shortcut help. A footer `keys` control opens the same one-line help. Shortcuts ignore typing in fields and leave Ctrl/Cmd combos to the browser.
- Tests: new `tools/details-keys.test.js` covers the detail line, per-account expansion, keys help, each shortcut and the filter reset; panel-map, layout, build and README gates pass. No new network calls and no change to pacing, enrollment or claims; ToS risk is unchanged. The paste artifact is 1,299 lines, 1 under the 1,300 wall.

## 4.5.0 — 2026-12-17

- Add an `auto` toggle beside `min` that hides every quest the script cannot drive (achievement, console, not-yet-started and voice activity without a key) while claimed quests stay as history. It stacks with the state, type, reward, name and Orbs filters, names itself in the `Showing` line (`Showing all · auto · 4 of 8`), narrows `select all` and `copy plan`, and saves per account under `dqc-auto`.
- Add a `fit` toggle that hides dated quests whose remaining work outruns the time left before they expire; quests without a deadline and the claimed history stay. An empty view caused by either toggle names it and offers one `Show every quest` action that clears both; each toggle saves per account under `dqc-fit`.
- Tests: new `tools/auto-fit-filter.test.js`; the panel layout, map, style and README gates pass. No new network calls, no change to pacing, enrollment or claims; ToS risk is unchanged. The paste artifact is 1,290 lines, 10 under the 1,300 wall.

## 4.4.0 — 2026-12-17

- Add a footer **copy plan** control that copies only the visible quests as a plain checklist (`[ ]` pending, `[*]` ready, `[x]` claimed, name, state, percent, Orbs and deadline) with every active filter applied (state, pinned, hidden, name, type, reward and Orbs floor). It works with click or Enter/Space, names visible and hidden counts, and reports a clipboard failure.
- Add a per-account **density** control (`roomy` / `compact`): compact hides the activity log and More stats block and tightens card padding, updates `aria-pressed`, label and title, and prefers the old saved key once.
- Tests: new `tools/copy-plan.test.js` and `tools/density.test.js`; the panel layout, theme, style and README gates pass. No new network calls, no change to pacing, enrollment or claims; ToS risk is unchanged. The paste artifact is 1,289 lines, 11 under the 1,300 wall.

## 4.3.99 — 2026-12-17

- Add a sixth sort mode, **By name**: ready and running quests come first, ordered case-insensitively by quest name, ties fall through to the progress order, and finished quests stay last. Pinned quests still sit above every mode. The sort button cycles progress → value → deadline → orbs → shortest → name, and its title and aria label name the next mode.
- Add an **Orbs floor**: a `min` button beside `reward` in the name row cycles `0`, `50`, `100`, `250`, `500` and `1000` Orbs and hides every quest that pays less. It stacks with the state filter, the type filter, the reward filter and the name box, names the floor in the `Showing` line (`Showing all · min 100 · 2 of 4`), offers `Show all Orbs` on an empty view, narrows `select all` to the visible quests and saves the choice per account under `dqc-min-orbs`.
- Tests: new `tools/name-sort.test.js` and `tools/min-orbs.test.js`; `tools/sort-value.test.js`, `tools/orbs-sort.test.js` and `tools/shortest-sort.test.js` follow the six-mode cycle. No new network calls, no change to pacing, enrollment or claims; ToS risk is unchanged. The paste artifact is 1,295 lines, 5 under the 1,300 wall.

## 4.3.98 — 2026-12-17

- Add **pinned quests**: each card gets a `pin` button beside `hide`. A pinned quest sorts to the top of every sort mode (progress, value, deadline, orbs and shortest), shows an accent edge and turns `unpin`. A `pinned (N)` chip appears beside the hidden chip and filters the list to pinned quests, stacking with the state filter, type filter, reward filter and name box. Pinned ids are saved per account under `dqc-pinned`, capped by the shared saved-id limit; a hidden pinned quest stays out of the pinned filter and out of the run. Log lines name `pinned <quest>` and `unpinned <quest>`.
- Tests: new `tools/pinned-quest.test.js` covers pin/unpin from the card, pinned-first order across all six sort clicks, chip visibility and count, the pinned filter, hidden pinned exclusion, and per-account storage with a second account inheriting none. `tools/panel-map.test.js` follows the rebuilt artifact. No new network calls, no change to pacing, enrollment or claims; ToS risk is unchanged. The paste artifact is 1,294 lines, 6 under the 1,300 wall.

## 4.3.97 — 2026-12-17

- Add a `reward` filter button beside `type`. It cycles `all`, `orbs` and `other` (quests without Orbs), stacks with the state filter, the type filter and the name box, names the reward in the `Showing` line (`Showing all · video · orbs · 2 of 5`), offers `Show all rewards` on an empty view and saves the choice per account under `dqc-reward`.
- Add a fifth sort mode, **By shortest**: ready and running quests first, then the timed work by seconds left ascending, count targets and activities after it, finished quests last. The sort button now cycles progress → value → deadline → orbs → shortest, its tooltip and aria label name the next mode, and the choice is saved per account under `dqc-sort`.
- Tests: new `tools/reward-filter.test.js` and `tools/shortest-sort.test.js`; `tools/orbs-sort.test.js` and `tools/sort-value.test.js` follow the five-mode cycle. No new network calls, no change to request pacing; ToS risk is unchanged. The paste artifact is 1,289 lines, 11 under the 1,300 wall.

## 4.3.96 — 2026-12-16

- Add a fourth sort mode, **By orbs**: ready and active quests come first by richest Orbs reward, finished quests stay last, and ties fall back to progress then source order. The sort button cycles progress → value → deadline → orbs, its tooltip and aria label name the Orbs reward order, and the choice is saved per account under `dqc-sort`.
- Tests: new `tools/orbs-sort.test.js`; `tools/sort-value.test.js` and `tools/deadline-sort.test.js` follow the four-mode cycle. No new network calls, no change to request pacing; ToS risk is unchanged.

## 4.3.95 — 2026-12-15

- Add a `type` filter button beside the quest name box. It cycles `all`, `video`, `game` and `other`, stacks with the state filter and the name box, and names the type in the `Showing` line (`Showing all · video · 3 of 5`). An empty result offers `Show all types`, and the choice is saved per account under `dqc-type`.
- Add a `select all (N)` control beside the type filter. It ticks every visible quest the script can drive and reads `clear (N)` to untick them; a cleared quest joins the per-account opt-out set, the label names the visible count, and the control hides when nothing on screen is selectable. A run that beats an activity quest is triggered for a newly ticked quest.
- Keep the name row inside 320 px: the row wraps, the input keeps a 140 px flex basis, and the two new buttons follow it on a narrow panel.
- Tests: `tools/type-filter.test.js` and `tools/select-all.test.js`; the paste artifact is 1,288 lines, 12 under the 1,300 wall.

## 4.3.94 — 2026-12-15

- Make panel preferences per account: the state filter (`dqc-filter`), sort mode (`dqc-sort`), Orb goal (`dqc-orb-goal`), game lane limit (`dqc-game-limit`) and video pace (`dqc-pace`) save under the account key, so two accounts on one client keep separate choices. A missing scoped value adopts the old device-wide key once; with no account resolvable the bare key stays the fallback.
- Add a footer `pace` control (`normal`, `slow`, `quick`) for the video tick gap: 7 to 9.5 s by default, 11 to 15 s to back off, 5 to 7 s near a deadline. The gap is named in the tooltip and screen reader label, and the value is saved per account.
- Reload the per-account pause set when the account changes, so a pause set on one account no longer shows on another account's cards after a switch.
- Tests: `tools/account-prefs.test.js` and `tools/pace.test.js`; the paste artifact is 1,287 lines, 13 under the 1,300 wall.

## 4.3.93 — 2026-12-15

- Add `claim all (N)` beside the ready Orbs strip when a ready quest exists. The first click arms an inline confirm (`confirm claim all (N)`), the second claims every ready unclaimed visible quest in order through `claim(quest, true)` with the shared 429 queue, and the log ends with `claimed X of N`. A failed claim stays claimable; hidden quests are skipped.
- Add per-card `hide` and a per-account hidden set (`dqc-hidden`). Hidden quests leave the list, the queue, the next-up card and the time left while full-list counts stay the same. A `hidden (N)` filter chip shows them, `N hidden · show` in the chart header restores them, and hiding every quest offers one Show hidden action.
- Add a saved `alert off/on` footer toggle. Turning it on or pressing Start creates the AudioContext, a new ready quest beeps once, and the tab title carries `(N ready)`. A missing audio API stays silent.
- Add `copy summary` in the footer: copies ready Orbs, next deadline, state counts and top quest as plain text and logs the copy; clipboard failure is reported.
- Lowercase labels in the filter row, filter counts, doctor rows, queue rows and footer counts. The `.dqc-fill` bar uses a 160 ms transform/opacity transition instead of a 300 ms width transition and stops under reduce motion.
- Tests: `tools/claim-all.test.js`, `tools/hide-quest.test.js`, `tools/alert-summary.test.js`; `tools/panel-filter.test.js` expects the hidden chip. The paste artifact is 1,278 lines, 22 under the 1,300 wall.

## 4.3.92 — 2026-12-15

- Add a lowercase quest name filter box under the filter row. It works together with the state filters, keeps the state counts and the header total on the full list, and shows `Showing all · 2 of 5` while a query is active. An empty result names the query and offers `Clear filter`.
- Add a third sort mode, **By deadline**: work first by nearest expiry, quests without a deadline after the dated ones, finished quests last. The sort button now cycles progress → value → deadline, and its aria label names the next mode.
- Compress eight small helper functions in `src/10-setup.js` onto single lines; the paste artifact drops to 1,266 lines with 34 lines of headroom under the 1,300 wall.
- Tests: `tools/name-filter.test.js`, `tools/deadline-sort.test.js`, and `tools/sort-value.test.js` updated for the three-mode cycle.

## 4.3.91 — 2026-12-15

- Auto next now counts down: while the run waits for new quests, the footer shows `waiting for quests · next check 0:42`, refreshes every second and stops when a new quest arrives or Stop is pressed.
- The deadline chip names the exact local end time in its tooltip and aria label (`next deadline 2h 14m`, `ends Mon 14:30`) so the countdown is not the only number.
- Tests: `tools/waiting-next.test.js` covers the countdown, its zero floor and the end time; the `--waiting-next` smoke run proves the countdown appears and clears with the real heartbeat.
## 4.3.89 — 2026-12-15

- The header countdown now says how many quests end together: `next deadline 20m · 2 due` when two or more quests expire inside the ten-minute window. The aria label names the count too.

## 4.3.87 - 2026-12-14

- Compress the paste file: short one-statement bodies share a line and two empty wrappers are gone. The build now keeps 14 lines of headroom under the 1300-line wall, so the next panel line does not fail the batch. No behaviour change and no new text.
- test: skip a control hidden by a width rule in the panel shot, so the 320 px check reports a clipped label only when a visible label is cut.

## 4.3.86 - 2026-12-14

- The userscript now starts on `https://discord.com/quest-home`, so the quest page works without opening a channel first. The header lists the new `@match` and the SPA route change still closes the panel.
- Keep a count target out of the Orbs/min rate. A quest that counts games or achievements has no seconds, so the rate and the time left would be invented; the card shows `0 / 1 · 20 Orbs` and the value sort places it as no rate. The time left and the finish clock skip it too.
- test: a voice activity with a count target in `tools/sort-value.test.js`.

## 4.3.85 - 2026-12-14

- Add a flat sort control to the filter row. **By progress** keeps the nearest work first; **By value** orders the list by Orbs per minute and prints that rate on each card. The choice is saved on this device.
- Add the **Best value** row to Check my setup, with the rate and the quest name. It reads the same quests, never a token.
- Ship the same panel as a Tampermonkey userscript, with an update action in the status row and one short line from the release notes.
- Keep the filter row inside 360 px: a compact label, a 4 px gap, and the All reset moves to its own line at 320 px.
- Test the order, the rate text, the saved choice and the doctor row; the suite has 4 more checks.

## 4.3.84 - 2026-12-14

- Add the **top reward** to the Orbs line. It names the highest single reward and the quest in the tooltip, so the best claim is visible without opening every card.
- Repeat the same number in the **Ready Orbs** row of Check my setup.
- Raise the Orbs line to 11 px. The line wraps inside the 360 px panel and keeps the 2x2 filter grid.

## 4.3.83 - 2026-12-14

- Show the Orbs that are ready to claim in the filter row. One click opens the Ready filter, and a zero state says `0 Orbs ready`.
- Fill the active filter with the accent colour and raise the four counts to 22 px.
- Add one **Show all** button to the empty filter view.
- Add a **Ready Orbs** row to Check my setup. The row reads the same ready quests and never includes a token.
- Test the strip, its click, the empty reset, the doctor row and the 320 to 640 px layouts.

## 4.3.82 - 2026-12-14

- Make the header version a link to the latest release, always.
- Check the release API once per paste, without blocking the panel. A newer tag turns the version into an **update vX.Y.Z** link with the release title; a failed read or an equal tag leaves it plain.
- Add a metadata test for the link and the per-paste check.

- Turn the four status counts into filter controls: Claimed, Ready, Running and Waiting. A short `Showing …` line says what the list contains and an All control clears the filter.
- Add an empty view for a filter with no quests and make Focus return to All when the next quest is outside the current filter. The filter is saved on this device.
- Test the filter counts, the saved value, the empty view, the Focus reset and the 2x2 filter grid at 360 px.

## 4.3.81 - 2026-12-14

- Replace the rounded cards with a flat ledger: serif title, tabular numbers, four large status counts, one accent colour and a 360 px width limit.
- Add **Next up**: one selected quest, nearest deadline first and then highest progress, with its progress, time left and Orbs. **Focus** scrolls to the row and marks it.
- Show `checking…` in **Check my setup** while the release request runs. The quest list has a clear empty state and a read error state.
- Test the focus card, the empty and error states, the setup checking row and the 360 px layout. The paste file is 1,297 lines.

## 4.3.80 - 2026-12-13

- Add an Orb goal under Orbs by state. One click cycles 500, 1000, 2000, 5000, 10000 and off. The bar counts claimed Orbs toward the goal and saves the goal on this device.
- Check my setup now proves panel storage with a write, read and remove of a probe key. The new `Panel storage` row says `read and write` or `blocked`.
- Cache the parsed task for each quest config. A render no longer parses the same task config again for every quest.
- Test the goal cycle, the saved value, the fallback, the task cache and the storage row. The paste file is 1,292 lines, 8 under the 1,300-line wall.

## 4.3.79 - 2026-12-13

- Add an Orbs by state bar: claimed, ready, running and waiting rewards, with the share of the total.
- Add a text key and a full `aria-label` for the new chart.
- Test the reward tally with empty, mixed, unknown and invalid rows, and test the rendered bar.

## 4.3.78 - 2026-12-13

- Show the work left and a `fits`, `late` or `manual` state in the Deadline runway.
- Add the cumulative serial plan, relative deadline labels and a chart text alternative.
- Make Check my setup a modal dialog: focus enters, Tab stays inside, Escape closes and focus returns.
- Write the dragged panel once per animation frame, not once per pointer event.
- Test the fit and late rows, the modal focus path and reduced-motion CSS.

## 4.3.77 - 2026-12-13

- Add a flat Deadline runway for the next four expiring quests, with hours or days left and an urgent label under 24 hours.

## 4.3.76 - 2026-12-13

- The setup check compares release versions numerically. An older tag is not "newer".
- A loaded quest store with zero quests says `0 quests loaded`, not `not loaded`.
- The quest mix shows claimed/total by type, for example `Video 1/3`.

## 4.3.75 - 2026-12-13

- A `Retry-After` sent as an HTTP-date, or with a capital letter, is honored instead of falling back to five seconds; the copied journal names when the cooldown ends, and the paste file has 60 lines of headroom again.

- A saved strike count is capped at 8, so corrupt storage cannot make every later 429 wait at the ceiling; the copied journal names the strike next to the cooldown.
- The paste file has 52 lines of headroom again after a pass that merged statements without changing behavior.
- The week strip keeps counting a completed quest after Discord drops it from the store; it reads the saved journal, as the month chart already does.
- The copied journal names the time left and the finish clock, and a finish after midnight says "tomorrow".
- Add a Check my setup screen that reads saved data only.
- Add a flat quest-mix bar by type.
- A cooldown that ends after midnight says "tomorrow" (or the weekday), so "03:00" cannot read as a past time.
- Stop then Start clears the old retry counters and history; the next join failure gets its full two retries.
- The cooldown and retry seconds now tick down while they are on screen, instead of waiting for the next request or the 60 s pulse.
- Check my setup shows the saved journal counts (`2 done, 1 skipped`), so a parked quest has a visible reason after a reload.
- A paused video card no longer shows a moving time-left estimate, and the queue header says `3 of 5` when more quests are selected than the three rows it can show.

## 4.3.74 - 2026-12-12

- Show when the teen daily quest cap resets. The timer starts at the third completion and lasts 24 hours.

## 4.3.73 - 2026-12-12

- Correct the chart row in the panel map and test every map row.

## 4.3.72 - 2026-12-12

- Add the panel map from the real module and artifact lines.

## 4.3.71 - 2026-12-12

- Show the top weekday in the seven-day summary.
- Add `PANEL-MAP.md` for the single paste file.

## 4.3.70 - 2026-12-12

- The paste build drops full-line comments. The artifact is 1,264 lines.
- The paste limit is now 1,300 lines.

## 4.3.69 - 2026-12-12

- The seven-day summary adds the average completed quests per active day.
- Split quest cards and lane work into focused source fragments.

## 4.3.68 - 2026-12-12

- feat: show the clock time when the selected quests should finish

## 4.3.67 - 2026-12-12

- The quest chart shows completed quests per week for the last four weeks. The bars use current quest completions and saved journal claims, count each quest once and leave an empty week at zero. The panel also documents how to publish as `ezurinho` instead of the GitHub Actions bot.

## 4.3.66 - 2026-12-12

- The seven-day summary now shows the current streak of days with at least one completed quest. A day still in progress does not break the run, and a gap stops it.

## 4.3.65 - 2026-12-12

- The quest chart now shows a seven-day summary: total completed, best day and seven bars for the last seven local days. Repeated quests count once.

## 4.3.64 - 2026-12-12

- The quest chart shows how many quests completed today and names the three-quest teen cap from the Discord FAQ. A local-day test covers midnight, duplicates and bad dates.

## 4.3.63 - 2026-12-12

- A quest with a bad target no longer hides the total time left for the other selected quests. The total test now covers that case.

## 4.3.62 - 2026-12-12

- The quest queue header shows the total time left for the selected quests. Paused, finished, unselected and manual quests are not counted. A test checks each case.

## 4.3.61 - 2026-12-11

- Show the per-quest retry countdown in the queue and keep the paused state visible. A join that fails now retries after 15 seconds and gives up after two tries. A test checks the countdown and the pause toggle.

## 4.3.58 - 2026-12-11

- The real-payload checker is not part of the unit coverage run. The README still says how to capture and test a payload.

## 4.3.56 - 2026-12-11

- The README says how to capture a real QuestStore payload and how to test it. The repo still has no captured client payload.

## 4.3.55 - 2026-12-11

- One changed quest shape stops the whole read with a clear API-change error. A valid quest can no longer hide a changed one.

## 4.3.53 - 2026-12-11

- The client checks the real quest payload shape. A changed Discord API now raises a clear error instead of showing an empty list.

## 4.3.52 - 2026-12-11

- A bad quest target cannot paint a negative or infinite progress bar.

## 4.3.51 - 2026-12-11

- The README shows the real panel at desktop and narrow widths.

## 4.3.50 - 2026-12-11

- The launcher checks GitHub at start, checks the new exe against the release
  sha256 and replaces itself. A failed check leaves the current launcher open.
- The panel footer says `made by ezur`.

## 4.3.49 - 2026-12-11

- Changing the panel channel or closing the panel cancels every lane timer, so
  no post can run in the background after the panel is gone.

## 4.3.48 - 2026-12-09

- A saved cooldown with less than a minute left now says `1 min left` instead
  of `0 min left`, so Start no longer looks parked with no wait.

## 4.3.47 - 2026-12-09

- The panel count says `claimed` only for quests whose reward is claimed. A
  completed quest that is still waiting for its reward no longer adds one.

## 4.3.46 - 2026-12-09

- The footer and log timestamps use a lighter grey, so they stay readable
  on the dark panel.
- The layout harness now runs the real `mount()`, `cardFor()` and `render()`
  against a stub DOM and asserts their HTML.

## 4.3.44 - 2026-12-09

- The header no longer wraps the title into three lines; the actions take
  their own row and the title stays whole.
- Quest names wrap to two lines instead of ending in an ellipsis, and the
  footer wraps without squeezing the lane count.
- `tools/panel-harness.js` renders the real stylesheet with fake quests at
  380, 480 and 640 px; `tools/panel-layout.test.js` guards the rules.

## 4.3.41

- Translate the remaining Spanish comments in the shipped console script, and add a gate that fails on a Spanish comment in the shipped source.

## 4.3.40

- The client module lookup scans the webpack module table once per run instead of once per store.

## 4.3.39

- Keep the console report columns aligned and remove the duplicate lane count.
- The visible panel, journal and status copy is English-only, and user-facing counts are whole numbers.
- The quest state machine is unchanged.

## 4.3.37

The game-lane label keeps its paused count. 4.3.36 appended that count to the
return value of `setAttribute`, so the panel showed the lane limit but dropped
the pause text; screen readers now receive the count too. The smoke test pauses
a quest and checks the rendered label, which 4.3.36 did not.

## 4.3.36

The panel is usable without a mouse. Status pills, claims and the game-lane
limit accept Enter and Space, every switch and icon button has an accessible
name, focus is visible, and the activity log is announced as it changes.

## 4.3.35

A corrupt saved panel position is cleared instead of being reused on the next mount.

## 4.3.34

Copy cleanup only: the panel diagnostic comment and the README no longer explain
what the code already says.

## 4.3.25

A cooldown belongs to the account that earned it.

- The cooldown was loaded only when its deadline was still ahead, so the
  previous account's deadline stayed live after a switch: the next account
  waited out it and then saved it as its own. The account's own value now
  always replaces it, and the switch reloads it like the other saved state.
- The smoke suite seeds a 34-minute cooldown for u1, opens the run as u2 and
  checks the panel does not report it, then switches back and checks it does.

## 4.3.24

The saved cooldown is read once the account is known.

- 4.3.23 moved the 429 cooldown to dqc-pause:<account> but read it while the
  paste was still evaluating, before any account could be resolved: the load
  read a "null" key, so a reload restarted the 34-minute limit from zero, and
  with no account a write landed on that shared key. The read is now
  coolDownLoad(), called at the start of a run once the account resolves and
  skipping the write when there is no key.
- The smoke suite's --retry mode restarts after its 429 and checks the panel
  says "cooldown from a previous paste".

## 4.3.23

The rate-limit cooldown belongs to the account too.

- `dqc-pause` was the other global key: a 429 on one account made every other
  account wait out the same 34-minute limit, and the panel showed its
  countdown for all of them. It is now `dqc-pause:<account>`, loaded at the
  paste and when the run starts, like the pauses it now sits beside.
- The smoke suite checks that the cooldown of a 429 is saved under the
  account key and that no global key is written.

## 4.3.22

A pause belongs to the account that made it.

- The paused set was the only saved state stored under one global key: pausing
  a quest on one account paused the same quest on every other account in the
  same browser. It is now stored as `dqc-paused:<account>`, like the opt-outs,
  the claims and the failed claims; the old global list is adopted once so the
  pauses already made are not lost.
- The smoke suite pauses a quest as `u1`, opens the run as `u2` and checks the
  pause does not follow, then switches back and checks it is still there.

## 4.3.21

The banner names the version that is running.

- The first line of the paste file had said 4.3.6 since that release; it now
  reads the same version as `VERSION`, and the checker rejects a banner that
  drifts from the package again.

## 4.3.20

The activity rule has one owner.

- `activityDriven` is the single predicate that decides whether an activity
  should be beating; the entry gate and the loop both read it. The duplicated
  rule was the direct cause of the 4.3.16 blocked asymmetry.
- No behavior change: the same six smokes pass, and the released script now
  matches the repository again.

## 4.3.19

Stop rejects the queue while it waits.

- Pressing Stop during a 429 pause left the queued requests waiting for the pause
  to end (up to the real retry_after), because only the drain loop could reject
  them. Stop now rejects the queue itself; the 4.3.17 note only held once the
  drain reached the queue again.
- A `--stop` smoke pins it: it waits for the 429 pause, presses Stop, and requires
  the queued callers to see "stopped" inside the window.

## 4.3.18

A hung request no longer wedges the queue.

- The deadline now races the POST itself, not only the queue wait: if the client
  swallows a call and never settles it, the caller is told and the queue moves on
  to the next request instead of waiting behind it forever.
- A new `--hang` smoke mode pins it: the first video post never settles, and a
  second video call must still go out. The old queue wedged at one call.

## 4.3.17

A rate-limited request keeps its own deadline.

- The 12 s deadline started when a request was *queued*, not when it was sent, so
  a request waiting behind a 429 pause was reported to its caller as a timeout at
  12 s and the queue sent it anyway after the pause, duplicating the retry.
- The deadline now belongs to each attempt: it starts before the post, is cleared
  on success, and is renewed on a server-hiccup or 429 retry. Stopping the run now
  settles the queued requests instead of leaving them for their timer.

## 4.3.16

The beat loop reads the block list, and the checkbox is proven.

- The beat loop and the entry gate now read the same block list. No writer blocks
  an activity mid-loop today, so this is a consistency guard rather than a
  reachable path: it stops the next writer from teaching only one of the rules.
- The smoke proves the checkbox path too: untick, no beats, re-tick, beats. That
  is the behaviour the README already claimed and nothing tested.
- The harness clock no longer carries an unused fake `Date`; scaled timers alone
  distinguish 4.3.13, 4.3.14 and 4.3.16.

## 4.3.15

A resumed card beats again at once.

- Pausing a card stopped its heartbeat, but resuming or ticking it again waited
  for the next 60 s pulse, so a resumed activity could sit a minute with no beat.
  `beatIfDriven` is now the single gate, and resume and the checkbox call it.
- The smoke suite proves both directions on a 40x harness clock: pause, no beats,
  resume, beats. The same proof used to cost 16 s of real time per mode.

## 4.3.14

A paused card stops its heartbeat.

- The video and game lanes honoured the tick, but `beat` kept sending
  `PLAY_ACTIVITY` heartbeats for a paused or unticked quest until its target, and
  the pulse restarted one the user had unticked. Both read the tick and the pause
  now, so a PAUSED pill means what it says and closing the beat sends the final
  `terminal` one.
- The smoke suite pauses a long activity and waits past its 15 s beat, so the
  heartbeat cannot keep running unnoticed.

## 4.3.13

The ETA flag has one owner.

- `pillState` already decided the pill, but the ETA was still re-ANDed with
  `pct < 100` in `cardFor`; the progress check now happens inside the same
  decision, so the card reads one flag and the two cannot disagree.
- No label, tooltip, data-id or clickability changed; the file stays under the
  1,300-line cap.

## 4.3.12

The card reads the pill's decision.

- `cardFor` recomputed `done`, `supported`, `later` and the
  paused/claim class that `pillState` had already decided, so the card could disagree
  with its own pill. The pill decision now also returns those flags, the ETA
  flag and its class, and the card reads them. No label text changed, and the
  file is 1,297 lines, under the 1,300 cap.

## 4.3.11

One owner for the pill decision.

- The pill decided text, tooltip and clickability in three separate spots: a
  quest could say "Done" and still answer the click, or say "Credited by the
  game" with no data-id. One `pillState(quest)` now returns the three together
  and the card only reads it, so the tooltip cannot drift from the click.
- No label text changed; the 1,300-line cap still holds.

## 4.3.10 — 2026-12-01

A card you left alone does not offer a pause.

- An unchecked quest kept a live "Pause this quest" pill even though the script
  never drives it. The pill now says **Not selected** and is not clickable, and
  a pause request for a quest that is not selected is refused instead of being
  logged as if it had happened.

## 4.3.9 — 2026-12-01

The pill only offers what the card can do.

- A done, not-yet-started, or undrivable card kept a clickable pill, so a click
  could log a pause for a quest that was not running. The pill is clickable only
  when there is something to pause, resume or claim, and its tooltip matches the
  label: **Done**, **Not started yet**, **Needs a linked console** or
  **Credited by the game**.

## 4.3.8 — 2026-12-01

A card says why it is not automatable.

- The pill on a console or achievement quest now explains itself: "Needs a
  linked console" or "Credited by the game", instead of the pause tooltip that
  does not apply to a quest this script never drives.

## 4.3.7 — 2026-12-01

A quest is finished on any key it offers.

- 4.3.6 left an achievement quest alone even when it also listed a video or a
  play key, while a video key beside an achievement was still driven. Keys are
  variants, not requirements: a quest with a drivable key is driven, and only a
  quest whose sole key is an achievement (or a console) is listed and untouched.

## 4.3.6 — 2026-12-01

An achievement is not a heartbeat.

- `ACHIEVEMENT_IN_ACTIVITY` and `ACHIEVEMENT_IN_GAME` were classified as an
  activity or a game, because their keys contain `ACTIVITY` and a play id. They
  were ticked and driven while the README already called achievements
  **NOT AUTOMATABLE**. Both are now listed and left alone.

## 4.3.5 — 2026-12-01

A console quest is not a desktop game.

- `PLAY_ON_XBOX` and `PLAY_ON_PLAYSTATION` contain `PLAY`, so they were
  classified as a desktop game: the stand-in was injected, the game lane was
  held and the quest sat at 0 %. Discord credits a console task from a linked
  console, so those quests are now listed and left alone. A quest that also
  offers `PLAY_ON_DESKTOP` is still finished on that key.

## 4.3.4 — 2026-12-01

The pre-Start boxes mean something.

- Every supported quest starts checked when the list opens, so unchecking one
  is an opt-out instead of a no-op. A pre-Start uncheck is saved.
- Start re-evaluates the defaults once a voice key exists (an activity needs
  that key to heartbeat), and a persisted opt-out is still not re-added.
- The smoke asserts a supported quest is checked before it unchecks it, and that
  the activity heartbeat still runs.

## 4.3.3 — 2026-12-01

Quests are on screen before Start.

- The panel used to show "No quests" until Start, so the checkbox had nothing
  to act on and the 4.3.2 save path was not reachable. Mounting the panel now
  reads the account's quests and renders the cards immediately, without sending
  a request.
- The smoke asserts the pre-Start list is populated before it unchecks a quest.

## 4.3.2 — 2026-12-01

A choice made before Start is not thrown away.

- **The account is resolved when the checkbox is used, not only on Start.** The
  pre-Start handler had no account key, so its write was skipped and the first
  selection re-added the quest. The key now resolves from the client before the
  run starts, and a smoke unchecks before Start and asserts it is neither
  selected nor driven.
- Account resolution is centralized in one helper; a changed account clears the
  old selection and opt-outs before hydrating the new account.

## 4.3.1 — 2026-12-01

- **Switching accounts starts a clean selection.** The saved sets were per account, but
  `selected`/`seen` still held the previous account's quest ids; a new account could keep
  driving them. A changed account now clears both sets and chooses again from its own
  opt-outs. The smoke switches from u1 to u2 and asserts u2 gets a quest u1 had vetoed.
- **No stable account id means no persistence.** The bare-key fallback is gone; the last
  resolved account is kept if a later lookup fails, and with no account at all, writes
  are skipped instead of mixing two accounts under one key.

## 4.3.0 — 2026-12-01

A re-paste used to forget every choice the panel had already made.

- **Opt-outs survive the paste.** Unticking a quest is saved per account and read before
  the first selection, so re-pasting (or a stop/start) no longer re-enables a quest the
  user deliberately excluded. Ticking it again clears the saved veto.
- **Claims are not repeated across pastes.** A successful claim is saved per account, and
  a completed quest with a saved claim is skipped instead of receiving a second
  `/claim-reward`. This also stops a re-paste from re-triggering a failed claim: the
  `claimFailed` set is saved too, so the card keeps its CLAIM pill and a claim is only
  retried when the user presses it.
- Saved ids are scoped to the signed-in account and capped at 200; switching accounts
  does not inherit the previous account's choices.
- Smoke covers hydration of all three sets, the saved opt-out being skipped before the
  first request, and both claim writes.

## 4.2.2 — 2026-12-01

- **A transient join failure is retried.** The pulse marked a quest seen before `/enroll`
  settled; a timeout or exhausted 5xx then left a mid-run quest permanently NOT JOINED.
  Failed joins now clear `seen`/`selected`, so the next pulse adopts and enrols it again.
- The file header now reports the same version as the panel and the release.
- The smoke fails `/enroll` twice for a new quest, then proves the next pulse retries and
  selects it.

## 4.2.1 — 2026-12-01

4.2.0 selected a quest discovered mid-run but left it unjoined, so the lane never drove it.

- **Late quests are enrolled, not just selected.** The pulse now runs the same join step as
  Start: a supported quest without `enrolledAt` sends `/enroll` (unless enrolment is blocked),
  and the store refresh lets the video or game lane pick it up.
- **A future quest is re-evaluated in place.** The initial pass only marks supported quests as
  seen, so a quest whose `startsAt` passes, or whose application id appears, is adopted on the
  next pulse instead of waiting for a reload.
- **A quest completed while running is claimed.** The old pulse iterated `pending`, which
  excludes completed quests, so the claim loop could never fire. It now scans the full list.
- The smoke suite adds an **unenrolled** late quest, moves a SOON quest into the past and adds a
  completed late quest; it asserts `/enroll`, selection and `/claim-reward` for each.

## 4.2.0 — 2026-12-01

A quest that appears while the run is live is not a quest the run has to wait for.

- **Quests discovered mid-run join the run.** The pulse already re-read the quest store every
  60 s, but the initial selection ran once, so a quest that appeared after Start was never
  ticked, enrolled or driven until the next paste. The pulse now adopts new supported quests
  the same way the initial pass does, and logs `new quest: … · added to the run`.
- **An unchecked quest stays unchecked.** Adopting is opt-out, not opt-in: the checkbox
  handler records the id in `state.optedOut`, so a quest the user deliberately unticked is not
  re-enabled when it reappears in the store. Ticking it again clears the veto.
- **The timer is testable and observable.** The pulse body is a named `pulse()` exposed as
  `window.__dqc.pulse()`, next to `__dqc.selected()`; the smoke suite adds a quest after Start,
  drives one pulse and asserts it is selected and logged. The diagnosis still counts the
  original eight quests, so the new case cannot hide behind a changed fixture.

## 4.1.0 — 2026-11-26

Two lanes, a bound on each, and a pause that only stops one quest.

- **The engine is split into a video lane and a game lane.** Video stays at one cadence for
  the whole account — that rule does not move: five parallel loops are five times the request
  rate against the same bucket, which is what earns a 34-minute 429. What the split buys is
  that a slow video quest no longer delays a play quest, and vice versa.
- **The game lane is bounded.** Discord schedules one heartbeat per stand-in process, so
  `pumpGames` keeps at most `gameLimit()` of them alive (1 by default), retires the ones whose
  quest completed, was blocked or was unticked, and backfills the free slot from the queue.
  The limit is saved in `localStorage` under `dqc-game-limit`; clicking the `game n/n` readout
  in the footer cycles it 1 → 2 → 3.
- **Pausing one quest does not stop the run.** Clicking a card's status pill pauses that quest
  alone: the video cadence keeps its rhythm on the others, the game lane releases that process
  and starts the next quest in its place, and the pill reads **PAUSED** until it is clicked
  again. The list is saved in `localStorage` under `dqc-paused` and survives a re-paste.
- `window.__dqc` exposes `stop`, `pause(id)`, `resume(id)` and `lanes()` for the console, so a
  paused quest can be resumed without hunting for the card.
- The footer carries both lanes: `video 1/1 · game 1/1`, plus the paused count.
- The smoke suite starts two playable game quests on a limit of one, then asserts the lane
  never exceeds its limit, that the video lane is still single-cadence, that pausing the active
  quest frees its process and backfills the slot, and that resuming clears the pause.

## 4.0.1 — 2026-11-26

The new smoke case found a real one on its first run.

- **A quest that has not started was still being enrolled.** `isSupported` learned about
  `startsAt` in 4.0.0 and the card reflected it, but the selection pass and the drive loop
  still called it with the task alone, so the run picked the quest, asked to join, and put a
  future quest on the block list with the 404 it earned. Both call sites pass the quest now,
  and `enroll` refuses anything this client cannot drive.
- The smoke suite covers the two states that were only asserted by the checker: a quest with a
  future `startsAt` must render **SOON**, keep its box disabled and send no request naming it,
  and a claim refused on both attempts must leave a **CLAIM** pill and never retry on its own —
  asserted again after a Stop/Start, which is where a timer would have shown up.

## 4.0.0 — 2026-11-26

The pass that came out of reading every other tool's source and Discord's own quest
documentation. Nothing here is a rewrite; every item is a state the client already tracks
and this script was ignoring.

- **Quest access suspension is read and obeyed.** `questAccessSuspendedUntil` and
  `isQuestAccessSuspended` arrive beside `questEnrollmentBlockedUntil` on the quest store,
  and Discord's own client refuses to start any quest while they are set. This one locks
  every task type, video included. The run now stops with the date instead of heartbeating
  into a locked surface, and the footer says `QUEST ACCESS SUSPENDED` while it lasts.
- **Quests that have not started are left alone.** `config.startsAt` / `starts_at` is read;
  an unstarted quest shows **SOON**, its checkbox is disabled, and it is never enrolled.
  Before, every one of them answered 404 and landed on the block list.
- **The reward is on the card.** Orbs are summed from `config.rewards.rewards[].orbQuantity`
  and printed next to the progress, with the account total in the footer, so the run has a
  score instead of a pile of percentages.
- **The list is ordered by what matters.** Active quests first, highest progress at the top,
  then the ones this client cannot drive, then the finished ones. Twenty quests in fetch
  order was a wall of noise.
- **A failed claim is manual, not a loop.** Claiming is often gated by a captcha that no
  amount of retrying clears. Two attempts, then a **CLAIM** pill on the card that retries
  exactly once per press, and the auto-claim pass skips a quest that already failed so it is
  not re-POSTed every minute.
- `isSupported` now takes the quest as well as the task, so "not automatable" means the
  quest, not only its type.
- The diagnosis prints the access state and how many quests have not started, and the video
  sample line carries the orb value.
- The smoke suite runs a third time against a suspended store and asserts that the run
  sends zero requests; the orb line is asserted on the rendered card.

## 3.6.1 — 2026-11-26

The panel worked and the console filled with the client's own crash.

- `TypeError: Cannot read properties of undefined (reading 'toLowerCase')` from
  `setActiveIrProgressingPlayOnDesktopQuests`, thrown inside Discord's
  `RUNNING_GAMES_CHANGE` handler four times a second as soon as a play quest was
  completed. The handler lowercases fields of every running game; the stand-in carried
  only the fields this repo knew about, so the first one it did not know was `undefined`
  and every log line after it was noise.
- The stand-in now carries `distributor`, `sku`, `shortcutName` and `version`, and is
  wrapped in a `Proxy` that answers `''` for any other string field while leaving real
  properties, methods and symbols alone. The client can lowercase whatever it likes.
- A play quest with no application id is no longer ticked or announced: the stand-in had
  nothing to be, so it never advanced and only made the log look busy. It shows
  **NOT AUTOMATABLE** like the stream quests do.
- The smoke suite asserts both: a known field is a string, an unknown one is `''`.

## 3.6.0 — 2026-11-26

Six things the client was doing wrong, found by reading the run instead of the happy path.

- **Unchecking a card mid-run did nothing.** The single video cadence picked the next
  quest without asking whether it was still ticked, so a quest you turned off kept
  posting until the next paste. The selection is now part of the pick.
- **A video timestamp could outrun the wall clock.** `sent` climbed on its own when the
  store lagged, so after a slow patch the script claimed more seconds than the player
  had been running — the exact shape the endpoint answers with "not accepting
  progress". Every post is now capped at the value this run started from plus the
  elapsed seconds plus three of slack.
- **Expired quests were driven.** They answer 404 on every endpoint, which filled the
  log with `cannot join` and burned a request per pulse. `config.expiresAt` /
  `expires_at` now drops them from the list; a completed quest survives its expiry
  because the reward is still claimable.
- **A blocked enrolment was ignored.** `questEnrollmentBlockedUntil` was printed and
  then every quest asked to join anyway, one 404 per quest per run. While the block is
  live the run stops asking and drives only the quests already joined.
- **Every render rebuilt the list.** Once every eight seconds the cards were thrown away
  and rebuilt, which stole the checkbox focus and jumped the scroll. A signature of what
  is on screen decides whether to paint; the footer tally still updates every tick.
- **Hiding the panel was a one-way door.** `×` removed it and the README's answer was
  "paste again". A small **QC** chip in the corner brings the same panel back, so there
  is still exactly one copy running.
- `retry_after` is read as seconds but a millisecond answer is no longer multiplied by
  1000, which would have parked the queue for hours.
- `modules()` lost its broken indentation, and the checker grew four new invariants:
  the clock ceiling, the enrolment block, the expiry filter and the selection filter.

## 3.5.1 — 2026-11-26

The suite measured the queue, not the script.

- The smoke suite waited 2.6 s for the first video request. Every request goes through
  the client queue with a 250-500 ms gap, and on a fresh run the video tick is queued
  behind the enrolments and the claim, so the first post could land after the deadline and
  the rate-limit retry after that. It waits for the queue now.

## 3.5.0 — 2026-11-26

`PLAY_ACTIVITY` quests can now be driven, and they are no longer misread as games.

- Activity quests are credited by `POST /quests/<id>/heartbeat` with the call stream key,
  not by anything in a store. The key is built the way the client builds it:
  `call:<dm channel>:<user>` when you sit in a DM call, `guild:<guild>:<channel>:<user>`
  when you are in a server voice channel, and nothing when you are in neither.
- Because the key is 'no key, no heartbeat', an activity quest shows **NEEDS VOICE** and
  stays unchecked instead of silently doing nothing.
- Fixed a classification bug that would have made the feature useless: `PLAY_ACTIVITY`
  contains the substring `PLAY`, so every activity quest was typed as `GAME` and got a
  stand-in process instead of a heartbeat.
- A beat that Discord never credits stops after four attempts with
  `Discord is not accepting activity beats` instead of looping forever.
- The smoke suite now carries an activity quest, a DM call and a user, and asserts the
  heartbeat and its stream key.

## 3.4.0 — 2026-11-26

Play quests were invisible to the client, and now they are not.

- The stand-in was only injected through `getRunningGames` and `getGameForPID`. Canary
  decides quest eligibility from the visible and candidate views, so a game missing from
  `getVisibleGame`, `getVisibleRunningGames`, `getCandidateGames` and
  `getRunningDiscordApplicationIds` never gets a heartbeat scheduled and the quest sits at
  0 % forever. All six are patched now, each one only if the build has it.
- `RUNNING_GAMES_CHANGE` is dispatched again, with the `games` field. The missing field is
  exactly what made the client's handler throw "reading 'some'" and crashed ClipStore in
  2.3.0; the dispatch is inside a try/catch and the error is reported instead of killing
  the run.
- The stand-in is withdrawn when Stop is pressed, so the client stops scheduling
  heartbeats for a process that no longer exists.
- A quest waiting on its enrolment still registers its stand-in immediately, instead of
  waiting up to a minute for the next pulse.
- Module lookup accepts a method carried directly on the object, not only on its
  prototype.
- The smoke suite asserts that a game is announced with the `games` array and withdrawn
  on Stop.

## 3.3.0 — 2026-11-26

Find the store even when every name changed.

- `QuestStore` is now matched by `constructor.displayName` as well as by a prototype
  method. Discord renames minified export keys between builds; the class name survives.
  Orion matches its stores the same way.
- The smoke suite runs twice, once with a prototype-shaped store and once with a
  displayName-only store, so both discovery paths are executed.

## 3.2.0 — 2026-11-26

The failure paths get a test too.

- The smoke suite now throws a 429 with `retry_after` at the first video post and a 404
  at every enrolment, then asserts the retry happened, the 429 was logged, and the 404
  was reported instead of swallowed. Backoff and error reporting were the two paths
  nobody had ever executed outside a live client.

## 3.1.0 — 2026-11-26

- Unchecking every quest ran *every* quest: the guard was `state.selected.size &&`,
  so an empty selection fell through to "no filter". An empty selection now means
  nothing runs.
- The smoke suite covers the picker (uncheck, restart, nothing driven), the claim path
  with its sealed blob, the `?` diagnosis, and that Stop really stops the requests.

## 3.0.0 — 2026-11-26

Every render since 2.6.0 threw, and this is the fix.

- `cardFor` read `supported` six lines before declaring it. That is a temporal dead
  zone error, not a syntax error, so `node --check` was happy and the panel still
  looked ready: pressing Start logged `[dqc] ReferenceError: Cannot access 'supported'
  before initialization` and then nothing. 2.6.0 through 2.9.0 were broken the moment
  the quest list was drawn.
- The flag now comes from `isSupported(task)`, declared above its first use.
- `tools/smoke.js` boots the real bundle in a Node VM with a stub DOM and fake webpack
  modules, presses Start, and asserts a video post plus an enrolment. `npm run check`
  runs it, so a crash of this shape cannot ship again.

## 2.9.0 — 2026-11-26

Small things that make the traffic look less like a script.

- Gaps between requests are jittered (250-500 ms) instead of a fixed 300 ms.
- Repeated 429s back off exponentially (2x, 4x, 8x) rather than a flat multiplier.
- The stand-in game now carries `exeName`, `exePath` and `cmdLine` derived from the
  application id, which is what the client's own entries have.
- Pressing Start clears the previous run's marks, so a retry is a retry.

## 2.8.0 — 2026-11-26

Documentation that matches the code, and regressions that stay dead.

- README rewritten: the old one still promised 5 s of video every 900 ms and a
  `RUNNING_GAMES_CHANGE` dispatch, both removed versions ago. It now documents the real
  cadence, the sealed enrolment body, auto-claim, the picker and the `?` diagnosis.
- New troubleshooting section: how to read `blocked until`, `app none`, `joined` and
  `Discord is not accepting progress`, in that order.
- `npm run check` now asserts the eight fixes as regression invariants, so a later edit
  cannot quietly bring back the game dispatch or drop the sealed blob.
- A failed claim is retried once after 3 s; a 404 is not.

## 2.7.0 — 2026-11-26

Ask the client what it holds.

- `?` in the header prints a diagnosis to the log: quest-related store keys, the
  enrolment block date, counts by task type, joined/done totals, and for the first video
  quest its task keys and application id. That is the difference between "no funciona"
  and knowing which field is empty.
- Four consecutive video posts with the store value unchanged means Discord is not
  accepting progress; the quest is marked and the log says so, instead of posting into
  the void every 8 s.

## 2.6.1 — 2026-11-26

- `RUNNING` never appeared: the label still checked the per-quest timer map that the
  single video loop replaced. It now reads the selection and the running flag.

## 2.6.0 — 2026-11-26

Pick what runs, and never run twice.

- Every card has a checkbox, selected by default for video and game quests. Start only
  drives what is ticked, so a broken quest can be left out without editing the file.
- `STREAM` and `ACHIEVEMENT` cards say NOT AUTOMATABLE and their checkbox is disabled:
  a stream needs a real Go Live with another person in the channel, and achievements
  are validated by the game or the activity backend, not by the client.
- Pasting again stops the previous instance first. Before, the old panel's timers kept
  running, so two video loops and two request queues hit the same account.

## 2.5.0 — 2026-11-26

The July 2026 field move, and video first.

- Discord moved the quest application id from `config.application.id` to
  `config.taskConfigV2.tasks.<KEY>.applications[0].id`. Reading only the old path gave
  `undefined`, so every play quest registered a stand-in with no app and nothing
  advanced. Both paths are read now.
- A quest offering `WATCH_VIDEO` is driven as video even when it also lists a stream or
  a play task. Video is the path that still works; a broken play task was winning the
  selection and parking the quest.
- The pulse no longer re-registers stand-ins for quests already marked unavailable.

## 2.4.0 — 2026-11-26

Progress stops going backwards.

- The video loop worked from the snapshot taken when Start was pressed, so
  `questValue` returned the same number for up to a minute and Discord kept receiving
  the same `timestamp`. The store is re-read before every tick, and the highest value
  sent is remembered as a floor.
- Completed quests are claimed during the run, not only at the start, and each quest is
  claimed once per session.

## 2.3.0 — 2026-11-26

Stop crashing Discord's own handlers.

- 2.2.0 dispatched `RUNNING_GAMES_CHANGE` with a hand-built process object and the
  client's ClipStore threw `Cannot read properties of undefined (reading 'some')` on
  every beat. That is an error in their code caused by an incomplete object on ours, so
  the dispatch is removed: the `RunningGameStore` patch stays, which is what the
  heartbeat reads.
- `stop()` restores the patched store methods instead of leaving the client altered.
- Nothing else changes; the video path never used the dispatch.

## 2.2.0 — 2026-11-26

The requests now carry what Discord's own client sends.

Source: `nyxxbit/discord-quest-completer` (`index.js` v4.11.5), whose comments document
this against the live client. Two things were missing from every call we made:

- **`traffic_metadata_sealed`**: a per-quest blob the server issues with the quest list
  and the client echoes back on `enroll` and `claim-reward`. Bodies are now
  `{ platform: 0, location: 11, is_targeted: false, metadata_sealed: null,
  traffic_metadata_sealed: <quest.trafficMetadataSealed> }`, which is what the 404s were
  about: `{ location: 1 }` is not the shape the client sends.
- **Tasks delivered as a `Map`**: `Object.keys()` on a Map is empty, so quests read as
  "no tasks" and were skipped without a line in the log. `taskKeysOf`/`taskAt` handle
  both shapes, and `taskConfigV2` wins when it carries tasks.

Also new:

- **Auto-claim**: a completed quest without `claimedAt` posts `claim-reward`, so the
  rewards of the three you finished stop sitting there unclaimed.
- **Enrolment block**: `questStore.questEnrollmentBlockedUntil` is logged with its date
  when set. That is Discord saying it stopped accepting enrolments on the account, and
  no retry will change it.

## 2.1.0 — 2026-11-26

Nothing waits for enrolment any more.

- 2.0.0 still logged nothing because the run enrolled every quest **before** printing
  anything, and `Promise.all` over 46 requests meant a quiet panel until the slowest
  one settled (or timed out, 25 s each, serialised). The classification and the log now
  come first; enrolment is fire-and-forget per quest.
- Requests time out in 12 s instead of 25 s.
- A quest that is not enrolled is logged as `not joined · asking to join` and picked up
  by the 60 s store refresh when Discord accepts it, instead of being written off.

## 2.0.0 — 2026-11-26

It stops hanging, and it tells you where.

- The 1.9.0 run died silently after `49 quests on this account`: `enroll` awaited a
  request that Discord's client never settled while rate limited, so `run()` never
  reached `running: leave the app open` and nothing else happened. Every request now
  has a 25 s deadline.
- `run()` is wrapped: a crash logs the message and the stack instead of vanishing, and
  an `unhandledrejection` listener catches anything that escapes.
- `taskOf` no longer throws on a quest without `config`, which is what an uncaught
  rejection during the loop would have looked like.
- Enrolment runs concurrently instead of one long serial chain.
- Each quest logs its state as it is picked up: `Firefox Browser · VIDEO · 0/142`, so a
  quiet panel now means a real reason, not a swallowed exception.

## 1.9.0 — 2026-11-26

The cooldown survives a reload, and repeated strikes escalate.

- `pauseUntil` is saved in `localStorage` (`dqc-pause`). Re-pasting during a 34-minute
  limit used to start the count from zero and earn another one; now the panel resumes
  the old cooldown and says how long is left.
- Every further 429 on the same session multiplies the wait (up to 4x); the log names
  the strike, so a repeating pattern is visible instead of a single silent pause.
- Pasting while limited logs `cooldown from a previous paste: N min left` before it
  reads anything.

## 1.8.0 — 2026-11-26

One cadence for the account, and the cooldown is visible.

- The video loop used to run per quest: four quests meant four loops against the same
  rate-limit bucket. There is now a single loop that advances one quest at a time,
  round-robin, every 7-9.5 s. That is what earns the 429s in the screenshots.
- While limited, the footer counts it down (`rate limited, 33:48 left`) instead of the
  panel looking frozen.
- The selected quest is re-read from the store on every turn, so a finished video stops
  immediately instead of waiting for the next 60 s pulse.

## 1.7.0 — 2026-11-26

Video progress at the speed a player actually posts it.

- `video-progress` now runs on a randomised 7-9.5 s loop with six-decimal fractional
  timestamps, which is Discord's own player cadence. The old loop posted 5 s of video
  every 900 ms, five times faster than anything a browser does, and that is what
  produced the 429s.
- Game quests keep one stand-in process per app instead of a new pid every 15 s, and
  `getGameForPID` is patched too, so Discord's own 60 s heartbeat can find it. The
  dispatch now repeats every 60 s, matching the heartbeat.
- ETA is real seconds again, since progress advances at real time.

## 1.6.0 — 2026-11-26

Quests the account cannot join stop pretending they can.

- A 404 from `enroll` marks the quest UNAVAILABLE and logs `cannot join: <name>`.
  Before, it printed `[object Object]` and tried again on every cycle.
- The ETA only appears for quests that are actually advancing; a NOT JOINED card no
  longer promises `~26s left`.

## 1.5.0 — 2026-11-26

The panel tells you how long it will take, and survives a reload.

- Each card shows an ETA (`~2 min left`) computed from the real 5 s-of-video-per-900 ms
  ratio, not from a guess.
- A 5xx or a 502 retries once after 2 s instead of dropping the quest.
- The panel remembers where you dragged it (`localStorage`, per browser).

## 1.4.0 — 2026-11-26

Stops hammering quests that cannot answer.

- A 404 on `video-progress` marks that quest UNAVAILABLE and stops its timer, instead
  of retrying every 900 ms until the queue turns into 429s.
- A 429 pauses every video for the `retry_after` window instead of only the request
  that hit it.
- Quests that are still `NOT JOINED` after enrolling are skipped with a reason in the
  log, so the panel says why instead of pretending they are queued.
- Errors read `body.message` first: no more `video error: [object Object]`.

## 1.3.0 — 2026-11-26

Finds the modules the client actually ships.

- The old search matched the first module that merely mentioned `getQuest`, which was
  the i18n table: the panel listed two quests named `undefined` and posted to
  `https://discord.com/[object Object]`. Modules are now identified by a prototype
  method (`getQuest`, `flushWaitQueue`, `getStreamerActiveStreamMetadata`) and their
  mangled export key is read from the object that has it.
- Task config falls back to `taskConfigV2`, so quests without `taskConfig` are read
  instead of skipped.
- Requests are serialised through one queue with 300 ms spacing and a real 429 wait
  from `retry_after`, instead of firing in parallel.
- Enrolment sends `{ location: 1 }`, the body the client sends.

## 1.2.0 — 2026-11-26

A panel worth looking at.

- Header is a gradient bar with a logo tile, the version chip and three compact
  buttons; the window is rounded, translucent and draggable by its header.
- Every quest is a card with a type icon, a status pill (RUNNING / QUEUE / DONE) and a
  gradient progress bar that reads `342 / 900 s · 38%` instead of a bare number.
- The log is timestamped, colour-coded (ok / err) and capped at 140 rows.
- The footer counts claimed quests and names the shortcut to reopen the panel.
## 1.1.0 — 2026-11-26

A script for the console, not an extension.

- Dropped the userscript header and the `.meta.js`: the file is copied whole and
  pasted into the Discord app's DevTools console (Ctrl+Shift+I).
- Re-pasting removes the previous panel, so two copies can never drive one quest.
- README covers the first-time `allow pasting` prompt and Discord's self-XSS notice.

## 1.0.0 — 2026-11-26

First release.

- Panel with Start/Stop, quest list with live progress, and a log.
- Video quests advance `/quests/<id>/video-progress` by 5 s every 900 ms.
- Game quests dispatch `RUNNING_GAMES_CHANGE` every 15 s.
- Enrollment for quests that were never accepted.
