## Repo agent lock dependencies and streak decay (4.64.0)

1. Run `node tools/agent-cli.mjs status`: the first line keeps `agent: ... · hit rate NN% (wins/tries) · N blocked`; each kind line still shows `rate`, `confidence` and `streak`, and a block shows its `retry after` time.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation includes `lock_deps` and `lock_meta` with their `ms`, and nothing is written.
3. Change a dependency range in `package-lock.json` root `packages[""]` (for example `devDependencies.playwright`), run `node tools/agent-cli.mjs run`, and see `sync_lock_deps` copy the range from `package.json`; run it again and the action reports no change.
4. Give a kind two failures 7 days before the observation time and check that `agent.streakFactor(memory, kind, context, now)` returns `8/9` instead of `0.8`; a fresh streak still returns `0.8`.
5. Run `npm run test:round464`, `npm run test:round463`, `npm run test:round462` and `npm run check`.

## Repo agent lock metadata and context streak penalty (4.63.0)

1. Run `node tools/agent-cli.mjs status`: the first line keeps `agent: ... · hit rate NN% (wins/tries) · N blocked`; each kind line still shows `rate`, `confidence` and `streak`, and a block shows its `retry after` time.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation includes `lock_meta` and the other checks with their `ms`, and nothing is written.
3. Change the `name` or `version` in `package-lock.json`, run `node tools/agent-cli.mjs run`, and see `sync_lock_meta` copy the values from `package.json`; run it again and the action reports no change.
4. Give one kind and context two failures in history and check that `agent.streakFactor(memory, kind, context)` returns `0.8` while another context returns `1`.
5. Run `npm run test:round463`, `npm run test:round462`, `npm run test:round461` and `npm run check`.

## Repo agent workflow pins and streak penalty (4.62.0)

1. Run `node tools/agent-cli.mjs status`: the first line keeps `agent: ... · hit rate NN% (wins/tries) · N blocked`; each kind line still shows `rate`, `confidence` and `streak`, and a block shows its `retry after` time.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation includes `workflow_pins` and the other checks with their `ms`, and nothing is written.
3. Add an unpinned `uses: actions/checkout@v7.0.1` line to a workflow file and run `node tools/agent-cli.mjs run`: `pin_workflow_actions` pins it from the known pin in another workflow file; run it again and the action reports no change.
4. Give a kind a failure streak of 2 and check that `agent.streakFactor()` returns `0.8`; a streak of 0 or 1 returns `1`.
5. Run `npm run test:round462`, `npm run test:round461`, `npm run test:round460` and `npm run check`.

## Repo agent explore bonus and duplicate check cleanup (4.61.0)

1. Run `node tools/agent-cli.mjs status`: the first line keeps `agent: ... · hit rate NN% (wins/tries) · N blocked`; each kind line still shows `rate`, `confidence` and `streak`, and a block shows its `retry after` time.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation includes `check_tests`, `check_dupes` and the other checks with their `ms`, and nothing is written.
3. Add a duplicate `node tools/check.js` step to `package.json` `check`, run `node tools/agent-cli.mjs run`, and see `dedupe_check_script` remove the duplicate; run it again and the action reports no change.
4. Give memory a win for one kind and check that an untried kind gets the `0.02` exploration bonus on its score while tried kinds keep the plain score.
5. Run `npm run test:round461`, `npm run test:round460`, `npm run test:round459` and `npm run check`.

## Repo agent time decay, adaptive cooldown and check test sync (4.60.0)

1. Run `node tools/agent-cli.mjs status`: the first line keeps `agent: ... · hit rate NN% (wins/tries) · N blocked`; each kind line still shows `rate`, `confidence` and `streak`, and a block shows its `retry after` time.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation includes the new `check_tests` check with its `ms`, and every `tools/*.test.js` file is listed in `npm run check`. Nothing is written.
3. Remove one test step from `package.json` `check`, run `node tools/agent-cli.mjs run`, and see `sync_check_tests` put the missing `node tools/<file>` steps back; run it again and the action reports no change.
4. Make an action fail 3 times in a row: the block starts at 6 hours after the second failure, doubles to 12 hours on the third failure and caps at 24 hours; a success clears the block.
5. Add history rows for one kind a week apart: `agent.recentRate()` gives the older outcome half the weight of the same-day positional weight.
6. Run `npm run test:round460`, `npm run test:round459`, `npm run test:round458` and `npm run check`.

## Repo agent learning pass (4.59.0)

1. Run `node tools/agent-cli.mjs status`: each kind line shows `rate`, `confidence` and `streak`; a block shows its `retry after` time. The first line keeps the shared format `agent: ... · hit rate NN% (wins/tries) · N blocked`.
2. Run `node tools/agent-cli.mjs run --dry-run --json`: the observation has `duration_ms` and each check has `ms`, including the new `round_scripts` check. Nothing is written.
3. Remove `test:round459` or the round459 entry from `package.json` `check`, run `node tools/agent-cli.mjs run`, and see `sync_test_script` put both back; run it again and the action reports no change.
4. Make an action fail twice (for example add a Spanish line to `README.md`): after two failures the entry is blocked with an `until` time 6 hours ahead, and later cycles skip it. After the cooldown the agent tries it again; a success clears the block and resets the kind streak to 0.
5. Run `npm run test:round459`, `npm run test:round458` and `npm run check`.

## Repo agent (4.58.0)

1. Run `node tools/agent-cli.mjs status` and check the line `agent: ... · hit rate NN% (wins/tries) · N blocked`. A fresh memory reads `agent: nothing to do · hit rate 0% (0/0) · 0 blocked`.
2. Run `node tools/agent-cli.mjs run --dry-run`: it observes the repo checks, ranks the candidates and writes nothing. `git status` stays clean and `.agent/memory.json` keeps the same bytes.
3. Break a safe check on purpose (for example change the version in `src/10-setup.js`, or edit a file after `npm run build`), run `node tools/agent-cli.mjs run`, and see the matching fix in the output and a new history row in `.agent/memory.json`. Run `npm run build` and `node tools/agent-cli.mjs run` again: `SHA256SUMS.txt` is refreshed when needed.
4. Make an action fail twice with the same kind and context (for example add a Spanish line to `README.md`): after two failures the entry appears in `blocked`, and later cycles skip it and print `N blocked`. A success for the same kind and context clears the block.
5. Open the panel footer: the agent line shows the last decision, hit rate and blocked count in dark, light and rgb themes; click it or press Enter to run a browser cycle and see the log line. Run `npm run test:round458` and `npm run check`.

## Shared game turn, 25 minute credit limit, auto claim pacing and game data re-announce (4.57.0)

1. Start two game quests on the same app. Let only the second quest move: the first card says `waiting turn` with no `~N min left` ETA, the second keeps its ETA, and the first quest stays on the shared stand-in past 3 minutes with no `game closed` line. When the first quest gets progress, `waiting turn` goes away and its ETA returns.
2. Leave a shared game quest with no credit for 25 minutes (its last credit or activation). The log says `no progress from Discord for <name> in 25 min · skipped`, the card pill says `UNAVAILABLE`, and the stand-in stays for the other quest on the same app.
3. Let two quests become ready at the same time while the panel runs: the first auto claim goes out at once and the second waits 2.5 to 6.5 seconds for the claim queue gap.
4. Start a game quest whose stand-in starts with the fallback name and exe. When `/games` returns a different name or exe, the dispatcher receives a second `RUNNING_GAMES_CHANGE` with empty `added` and `removed` lists and the stand-in has the real name and exe. A game with no exe sends no second event.
5. Run `npm run test:round457` and `npm run check`.

## Enrolment block joins, refresh merge, shared game re-announce, claim before Start and game data retry (4.56.0)

1. With a live enrolment block (`questEnrollmentBlockedUntil` in the future), press Start with one joined video quest and one unjoined quest selected. The log says `Discord blocked enrolment until ... · driving joined quests only` and `1 quest waiting for Discord to accept new quests again`. The unjoined card pill title says `Waiting for Discord to accept new quests`, no `/enroll` request goes out for it, and the joined video quest still posts progress.
2. Clear the block and let the pulse run. The log says `Discord accepts new quests again · joining waiting quests`, the waiting quest sends its `/enroll` request and joins, and its pill title goes back to `Pause this quest`.
3. Let a join fail 3 times: the log says `join gave up after 2 retries: <name> · tick it to try again`, the card is unticked, and the pulse does not adopt it again. Tick the card: the join is queued again.
4. Press CLAIM on a stopped panel: the log says `press Start first · claims run while the panel is started`, no request goes out and the journal marks nothing failed. Press Start and CLAIM again: the claim lands in history.
5. Start a second quest on the same game while the first stand-in is live: the dispatcher receives a second `RUNNING_GAMES_CHANGE` with empty `added` and `removed` lists. Open details on a game with no listed exe: the note `no exe listed · Discord may need the real game` appears when the data arrives.
6. Run `npm run test:round456` and `npm run check`.

## Game data from /games, game icon hash and game ETA (4.55.0)

1. Open a game quest with a real app id. The panel asks `GET /games?game_ids=<id>` first and uses the game name, `icon_hash` and real Windows exe from that reply. If `/games` fails or lists no Windows exe, the panel asks `/applications/public?application_ids=<id>` next. On the web userscript the same two paths are tried on `/api/v9` and then `/api/v10` with cookies.
2. A game with no Windows exe on either endpoint keeps its name, logs `no exe listed for <name> · Discord may need the real game` and shows the note in details.
3. Start a run with a game quest selected and another game quest waiting for the lane slot: the waiting card shows no `~N min left` ETA. When the stand-in is live the card shows its ETA. A selected video quest keeps its ETA, and an unselected quest shows none.
4. Run `npm run test:round455` and `npm run check`.

## UI/UX pass (4.54.0)

1. Open the panel in Simple (default): the header shows Start, light, advanced and hide; Stop is hidden until a run is live. Cards show details only; pin and hide are hidden. The footer hides empty closing, ready and next lines.
2. Switch to Advanced: the chart, queue, log, extra footer stats and tools row show. The search box takes its own row, More stats and the time budget are cards, and cards show pin, hide and details.
3. A ready quest has a filled gold claim pill. A checked box gets a soft accent ring. Open details on a quest with a reward image: the image is 48 px and sits on the right. An empty list shows the dashed empty card.
4. Open Check my setup, panel prefs and claim history: each sheet has a larger title and a primary close button. History rows brighten on hover.
5. Run `npm run test:round454`, `npm run check`, `node tools/panel-renders.js` and `node tools/panel-shot.js`; inspect the new renders in `docs/renders/`.

## Placeholder names, test task title, Nitro trial days and reward image (4.54.0)

1. Open a quest with `messages.quest_name: "PLACEHOLDER"` and a real `game_title`: the card shows the game title. With all names `PLACEHOLDER`, the card shows the quest id. Details do not show `app PLACEHOLDER`, `game PLACEHOLDER` or `by PLACEHOLDER`.
2. Open a mobile activity quest with `task_title: "[Prod] Full-moon"` and a real `task_description`: details show the description and not `[Prod]`.
3. Open a Nitro trial reward with `type: 5`, `quantity: 3` and no name: the card meta reads `Nitro trial: 3 days of Nitro`.
4. Open a quest with a reward image asset (`asset: "quests/<id>/<file>.png"` or an old bare `reward.jpg`): open `details` and the reward image shows in the details box. A placeholder, video asset or bad path adds no image.
5. Run `npm run test:round453` and `npm run check`.

## Theme game icon, reward code platform, co-sponsor and reward filter (4.53.0)

1. Open a quest with `game_tile_dark` and `game_tile_light`: in the dark theme the card shows the dark tile; click the theme button to light and the card shows the light tile. A quest with only `game_tile` keeps it in both themes.
2. Open a reward code quest with `rewards_config.platforms` `[4]` or `[1, 2, 4]`: the `claim-reward` request sends `platform: 4`. A quest with `[0, 1, 2, 3, 4]` sends `platform: 0`, and an old `reward_code_platforms: [4]` sends `platform: 4`. An in-game reward with `[4]` sends `platform: 4`, and a collectible stays `0`.
3. Open a quest with `cosponsor_metadata`: details show `co-sponsor <name>`. When the reward has no steps and no link, details show `redeem: <co-sponsor steps>`.
4. Click the reward filter: it cycles `all`, `orbs`, `code`, `collectible`, `nitro`, `ingame`, `other`. A reward code, collectible, Nitro trial and in-game quest each show under their own filter, and the empty view names the active filter.
5. Run `npm run test:round452` and `npm run check`.

## Game icon, reward facts, mobile activity note, Nitro credit goal and old redemption steps (4.52.0)

1. Open a quest with `assets.game_tile` (or `game_tile_dark` / `game_tile_light`): the card icon shows the game image from `https://cdn.discordapp.com/quests/<id>/<file>`. A quest with `PLACEHOLDER` or no tile keeps the plain icon. A broken image is removed and the plain icon stays.
2. Open a reward with `approximate_count: 300000`: details show `limited ~300,000`. Open a tiered quest with two rewards: details show `tiered · 2 tiers`. Claim a tiered quest with `claimed_tier: 2`: details show `claimed tier 2`.
3. Open an `ACHIEVEMENT_IN_ACTIVITY` quest with feature `36`: the pill title says `Needs the mobile app` and details say `finish in the Discord mobile app`. A quest without feature 36 keeps `credited by the activity`.
4. Click the Orb goal button until it reads `Orb goal 2800 · ... · Nitro credit`: the title says `Nitro credit costs 2,800 Orbs`. The next click goes to `5000`.
5. Open an old quest with `config.messages.reward_redemption_instructions_by_platform` and no reward-level steps: details show `redeem: ...` from the config messages.

## CTA link chip, quest brand dot, equal Nitro suffix and err.code already claimed (4.51.0)

1. Open a manual quest with `cta_config` (or an old quest with `get_game_link`): the card has a `link` chip. Click it: the CTA link is copied to the clipboard and the log says `cta link copied for <name>`. A supported quest has no `link` chip.
2. Open a quest with `colors.primary` (for example `#FF4655`): a small brand dot shows next to the name. A quest with no color or a bad color has no dot.
3. Open a reward with `orbQuantity: 200` and `premiumOrbQuantity: 200`: the card and details show `200 Orbs`, with no `with Nitro` suffix. A reward with `240` still shows `200 Orbs · 240 with Nitro`.
4. Claim a quest where Discord answers code `260010` on the error object (`err.code`, not only `err.body.code`): the log says `already claimed <name>`, the card says `DONE`, and the panel sends no second request.
5. Run `npm run test:round450` and `npm run check`.

## Reward modal claim body, already claimed reply, CTA subtitle and old quest fields (4.50.0)

1. Claim a reward-code quest: the `claim-reward` request sends `location: 25` and `platform: 0`. Claim an in-game reward with `rewards_config.platforms: [4]`: the request sends `location: 11` and `platform: 4`. Claim an Orbs or collectible quest: the request sends `location: 11` and `platform: 0`.
2. Claim a quest where Discord answers code `260010` (already claimed): the log says `already claimed <name>`, the card says `DONE`, and the panel sends no second request.
3. Claim a quest whose reply carries `user_status.claimed_at` or `questUserStatus.claimedAt`: the claim counts and the history keeps that time.
4. Open a manual quest with `cta_config.subtitle`: details show `cta: Get Tickets · In Theatres Christmas Day · https://...`. Open an old quest with `get_game_link` and `application_name`: details show `app <name>` and `cta: <link>`. Open an old reward code quest with `reward_code_platforms: [4]`: details show `redeem on PC`.
5. Open a tiered reward with base `200` and Nitro `240`: the card shows `200 Orbs · 240 with Nitro`, not `240 Orbs`. Two tiers with the same base pick the higher Nitro amount.
6. Run `npm run test:round449` and `npm run check`.

## Reward expiry Nitro note, manual CTA link and old reward tag (4.49.0)

1. Open a collectible quest with `expiration_mode: 3` and `expires_at`: details show `reward expires <date> · Nitro keeps it`. A quest with `expiration_mode: 2` and `expires_at_premium` shows `Nitro until <date>`, and one without a premium date shows `Nitro lasts longer`. A normal reward shows only `reward expires <date>`.
2. Open a manual quest with `cta_config` (for example a movie activity): details end with `cta: Get Tickets · https://...`. A supported video or game quest with `cta_config` adds no CTA link.
3. Open an old reward with `tag: 1` and no `type`: the card and details show `reward code · <name>`, and a claim fetches its code.
4. Run `npm run test:round448` and `npm run check`.

## Platform redemption steps, Nitro total, manual reasons and new quest count (4.48.0)

1. Open a reward-code quest whose `redemption_instructions_by_platform` has a cross-platform step and a platform step. With no code platform, details show the cross-platform step. After a code with `platform: 1` is fetched, details show the Xbox step; a `platform: 2` code shows the PlayStation step.
2. Open a quest with platform steps but no cross-platform step and no code platform yet: details show `redeem on Xbox, PlayStation, PC` (or the matching platforms) instead of one wrong step. After a code with `platform: 2` is fetched, details show the PlayStation step.
3. Add a quest that pays `200 Orbs` and `240 with Nitro` next to a `100 Orbs` quest: the footer count shows `300 Orbs · 340 with Nitro` and the Orbs bar shows `340 with Nitro`. A base-only list adds no Nitro total.
4. Open a game quest with no app id: details and the pill title show `no app id · finish by hand`. Open an activity quest with no voice channel: details show `join a voice channel first`.
5. Turn notifications on and add two new quests: one note shows `2 new quests` and its body ends with `+1 more`. A hidden or opted-out new quest sends no note.
6. Run `npm run test:round447` and `npm run check`.

## Redemption help, code platform, new quest notes and missing exe notes (4.47.0)

1. Open a reward-code quest with `redemption_instructions_by_platform` and expand details: the line shows `redeem: <how>` with markdown links cleaned and placeholder text skipped. A quest with `redemption_link` shows `redeem at <link>`, and a `{reward_code}` link takes the stored code.
2. Claim a reward-code quest whose reward code reply has `platform: 1` and `tier: 2`: details show `code <code> · Xbox · tier 2`. Switch Discord account: the code and its platform clear.
3. Turn notifications on and add a new unclaimed quest: one desktop notification shows `New quest` (or `N new quests`) with the quest name, reward and end time. The first list sends no note, a claimed quest sends no note, and an account switch takes a fresh baseline.
4. Open a game quest whose public application data has no Windows exe: the log says `no exe listed for <name> · Discord may need the real game` and details show `no exe listed · Discord may need the real game`. A game with a Windows exe adds no note.
5. Run `npm run test:round446` and `npm run check`.

## Public quest config, activity pills and paced actions (4.46.0)

1. Open the Quests page with a quest card that has only a title: the panel reads `GET /api/v9/quests/<id>` and then `/api/v10/quests/<id>` with no cookies, and the card shows the real name, task target, base Orbs, Nitro Orbs, claim deadline and end date. A failed read retries on the next load or pulse.
2. Open a done activity quest: the card shows `DONE` even when the quest is blocked. A done unclaimed activity shows `CLAIM`. A beating activity shows `RUNNING`. A paused or unjoined activity sends no heartbeat.
3. Queue two joins (or two claims) and make the first request slow: the second request waits for the first to finish, then waits the gap. Press Stop while the first request is in flight: the queued request does not go out.
4. Claim a quest whose reply has `claimed_at`: the history row keeps that time and the claimed Orbs. A claimed row from `GET /quests/@me/claimed` with no `claimed_at` uses the quest end date.
5. Send a reply with one progress key on an OR quest: the other key keeps its value and the card keeps the best progress.
6. Fail a game data read once: the next try asks the endpoint again. Fail the balance read on v10: the panel reads `/api/v9` and shows the balance.
7. Start with no client API: the log says `no client API · cannot send progress · reload the page or use the desktop app` and the run stops.
8. Run `npm run test:round445` and `npm run check`.

## Footer account gates and web userscript parity (4.45.0)

1. Set a quest store suspension on the account: the footer count shows `QUEST ACCESS SUSPENDED`, and its title names the date. Clear the store: the text and title clear. Set an enrolment block: the footer count shows `ENROLMENT BLOCKED`, and its title names the block date.
2. Open the web userscript without the client API and click `sync` in the history dialog: the panel reads `/api/v9` and then `/api/v10` `/quests/@me/claimed` with cookies, adds missing claimed quests to history and logs `history synced`. With no client API and no web session it logs the old clear line.
3. Open a claimed reward-code quest without the client API and click `code`: the panel reads `/api/v9` and then `/api/v10` `/quests/<id>/reward-code` with cookies, stores the code, shows it in details and copies it. A claim reply with no code fetches the code right away.
4. Start a game quest without the client API: the panel reads `/api/v9` and then `/api/v10` `/applications/public?application_ids=<id>` with cookies and uses the real game name and exe. A failed client API read falls back to the web read.
5. Complete a quest with `rewards_expire_at` in the future and copy the plan: the ready line ends with `claim by 2h` (or the matching time). A past claim window shows `claim window ended`.
6. Run `npm run test:round444` and `npm run check`.

## OR progress, reply merge and web claimed history (4.44.0)

1. Open a quest with two task keys and `join_operator: "or"`, such as `WATCH_VIDEO` and `WATCH_VIDEO_ON_MOBILE`, where Discord credits the mobile key: the card meta, percent, ETA, filters and video clock use the best task progress. A quest with `join_operator: "and"` keeps the chosen task value.
2. Join a quest whose enroll reply carries a quest user status: the card keeps the server join time and shows the progress from the reply. A heartbeat reply with progress and `completed_at` updates the card at once, stops the beat loop and sends the terminal beat.
3. Read `GET /quests/@me` with an enrolment block, a suspension and excluded quests, then read a clear response: the old block, suspension and excluded count clear. Press Start after a clear response: the old API state does not block the run. Switch Discord account: the old API state, retry state and stream key clear.
4. Open the web userscript without the client API (or with a failed client API read): `GET /quests/@me/claimed` is read from `/api/v9` and then `/api/v10` with cookies, and claimed history syncs.
5. Complete a quest with `rewards_expire_at` in the future and do not claim it: the card meta ends with `claim by 2h` (or the matching hours, days or minutes). A past claim window shows `claim window ended`. A claimed quest and an open quest show no claim deadline.
6. Start a game quest and wait for its stand-in: the card pill reads `RUNNING` and the card has the live style. Stop the run: the pill goes back to `QUEUE`.
7. Run `npm run test:round443` and `npm run check`.

## Live progress replies, console keys and account switch (4.43.0)

1. Start a video quest. When `POST /quests/<id>/video-progress` answers with a quest user status, the card meta, progress bar, percent, ETA and header update at once instead of waiting for the next pulse. A reply without a status keeps the old progress.
2. Open a quest whose progress arrives as a `Map` instead of a plain object: the card shows the real amount and percent, and the video tick starts from that amount, not from zero.
3. Open a quest with both `PLAY_ON_XBOX` and `PLAY_ON_PLAYSTATION`: it is MANUAL, the checkbox is off, the pill tooltip says `Needs a linked Xbox or PlayStation`, and `details` starts with `console · target <N> s`. A single console key keeps `Needs a linked Xbox` or `Needs a linked PlayStation`.
4. Open a quest with both `WATCH_VIDEO` and `WATCH_VIDEO_ON_MOBILE`: the task key is `WATCH_VIDEO`, so the desktop video lane drives it.
5. Rename a quest, join it in Discord, change its start date or end date: the card name, pill (`QUEUE`) and `ends in` text update on the next render.
6. Sync claimed history with a Nitro quest: `history`, today Orbs, streak and the session summary use `orb_quantity_claimed` when Discord sends it, and the reward amount when the field is missing.
7. Switch Discord account while the panel is open: the footer shows `balance —` instead of the old account number, the old reward code is gone, and a click on the balance reads `/users/@me/virtual-currency/balance` for the new account. A currency store value that differs from the fresh read stays untrusted.
8. Open `details` on a quest whose reward has `expires_at` or whose config has `reward_code_expires_at`: the line shows `reward expires <date>` and `code expires <date>`. Type a reward name such as `Goose Thug` in the search box: the quest stays.

Pass: `tools/round442.test.js` passes. Run `npm run check`.

## Claim reply checks, join captcha and hide activity (4.42.0)

1. Claim a quest whose reply has `claimed_at` set and a non-empty `errors` list: the log says `claim for <name> had a reward error: <message>`, the claim is logged as `claimed <name>`, the card says `DONE` and the header count updates at once.
2. Claim a quest whose reply has `claimed_at: null`: the panel retries once, then logs `claim failed for <name>: reward not confirmed · press CLAIM on the card`, saves the claim as failed and keeps the `CLAIM` pill. A quest that is completed with no claim shows the `CLAIM` pill; a claimed quest shows `DONE` even when the journal held a failed entry.
3. Claim a quest where Discord answers `Unknown Message` (code 10008) but the quest store already shows `claimedAt`: the log says `claimed <name>` and the card says `DONE`. With no claim in the store the log adds `press CLAIM on the card or claim it in Discord`.
4. Join a quest that Discord answers with a captcha: the log says `join needs the captcha for <name> · join it in the Discord Quests tab`, the join is not retried and no stand-in starts for it. A good join marks the quest joined at once and the game stand-in starts.
5. Start a game quest, press Stop and Start again in the same page: the stand-in is announced again with a new `RUNNING_GAMES_CHANGE` add event.
6. Switch to Advanced and press `hide activity` while a stand-in runs: Discord's `Display current activity as a status message` setting turns off, the log says `activity hidden while quests run · Stop puts it back`, and Stop puts it back with `activity setting restored`. After a reload with the restore marker the next load logs `activity setting restored after the last run`.
7. Type a publisher, a game title or a task title in the search box: matching quests stay. Open `details`: the line shows `by <publisher>` when it adds something new.

Pass: `tools/round441.test.js` passes. Run `npm run check`.

## Vencord fallback, claim captcha and game stall watchdog (4.41.0)

1. On a client with Vencord and no `webpackChunkdiscord_app`, press `Info`: the log says `diagnose: modules vencord` and the quest store is read. With no modules at all it says `diagnose: modules none` and `diagnose: no quest store · Discord Phoenix has no webpack · use the Electron client or the web userscript`.
2. Claim a quest that Discord answers with a captcha (`captcha_key` or `captcha_sitekey`): the log says `claim needs the captcha for <name> · claim it in the Discord Quests tab`, the claim is not retried, and the card keeps the `CLAIM` pill.
3. Start a game quest that Discord does not count: after 3 minutes with no progress the log says `no progress from Discord for <name> · game closed`, the stand-in is removed, and the card pill says `UNAVAILABLE` with the tooltip `This quest is skipped for now`. A shared stand-in stays while another quest on the same game still wants it.
4. Open `details` on a video quest with `config.messages.game_title`: the line shows `game <title>` instead of `app Discord`. A game title that matches the app or quest name is not repeated.

Pass: `tools/round440.test.js` passes. Run `npm run check`.

## Reward code on claim and video titles (4.40.0)

1. Claim a reward-code quest whose claim reply carries a code: the log says `claimed <name>` and `reward code for <name>: <code>`, the code is copied to the clipboard, and `details` shows `code <code>`.
2. Claim a reward-code quest whose claim reply has no code: the panel reads `GET /quests/<id>/reward-code` right away and logs the code.
3. Open `details` on a video quest with `video_metadata.messages.video_title` or `task.messages.video_title`: the line shows the video title.
4. Open `history` and press `sync`: the panel reads `GET /quests/@me/claimed`, adds missing claimed quests and logs `history synced: N claimed on Discord · M new`. Press `sync` again: it logs `history is up to date · N claimed on Discord`. With no client API it logs `history sync needs the client API · open the Quests page and retry`.

Pass: `tools/round439.test.js` passes. Run `npm run check`.

## Claimed history sync and API suspension (4.39.0)

1. Claim a quest in the Discord app, then press Start. The log says `history synced: N claimed on Discord · M new`, and `history` lists the quest with its claimed time and Orbs. Press Start again: nothing new is added and no sync line is logged.
2. When `GET /quests/@me` returns `quest_access_suspended_until`, Start stops with `Discord suspended quest access until <date> · stopping` and the setup check shows `Quest access suspended until <date>`. The later of the store and API dates wins.
3. When `GET /quests/@me` returns `is_quest_access_suspended: true`, the setup check shows `Quest access suspended` and the run stops.
4. When `GET /quests/@me` returns `excluded_quests`, the setup check shows `Excluded quests <N>` and `Info` logs `diagnose: N quest(s) excluded on this account`.
5. Open `details` on a quest with a future `starts_at`: the line shows `starts <date>`. The card pill says `SOON` and its tooltip starts with `Starts <date>`.
6. Start two quests on the same game with the game lane limit at 1: the log says `same game: <name> · 2 quests on one stand-in`.
7. Look at the daily line: it says `cap 3 (13-17)`.

Pass: `tools/round438.test.js` passes. Run `npm run check`.

## Real game data and reward codes (4.38.0)

1. Start a desktop game quest. The log says `game started: <name>`. After a moment the stand-in uses the real game name, icon, exe name, exe path and command line from the public application list. With no client API, the stand-in keeps the name-based fallback.
2. Open `details` on a claimed reward-code quest. The card has a `code` chip. Click it: the log says `reward code for <name>: <code>`, the code is copied to the clipboard, and `details` shows `code <code>`. Click it again: the code is copied again with no new request.
3. Open `details` on an unclaimed reward-code quest or a claimed Orb quest: there is no `code` chip.
4. Check the enroll body in the network log: it sends `traffic_metadata_sealed` with the sealed blob from the quest row or the quest store.
5. When `GET /quests/@me` returns `quest_enrollment_blocked_until`, the setup check shows `Enrolment block blocked until <date>`. The later of the store and API dates wins.
6. Select two quests on the same game with the game lane limit at 1: both start, the lane shows `Game 1/1 · 2 quests`, and only one stand-in is announced. Hide one quest: the stand-in stays. Hide the last one: the stand-in is removed once.
7. Select two quests on different games with the limit at 1: only the first game starts.

Pass: `tools/round437.test.js` passes. Run `npm run check`.

## Reward truth and paced joins (4.37.0)

1. Open a quest with Orb rewards and a Nitro amount (for example 200 base, 240 with Nitro). The card meta shows `200 Orbs · 240 with Nitro`; `details` shows the same reward text.
2. Open a quest without Orbs (collectible, reward code, in-game item or Nitro trial). The card meta shows `collectible: <name>` and `details` shows `collectible · <name>` instead of `no Orbs`.
3. Open `details` on a quest with `rewards_expire_at`: the line shows `claim by <date>`.
4. Claim a quest with a Nitro bonus: history, today Orbs and the session summary use the claimed Orb amount Discord reports.
5. Check a `PLAY_ON_MOBILE` quest: it is MANUAL and the pill says `Needs the mobile app`. A stream quest says `Needs Go Live with a friend`. Console quests say `Needs a linked Xbox` or `Needs a linked PlayStation`. Achievements say `Credited by the activity`, `Credited by the game` or `Credited by the app`. An unknown key with an event or title is credited by the app, not driven as a game.
6. Open `details` on an achievement quest with a task title or `account_link_instructions`: the line shows the task title and `link your account first`.
7. Press Start with several unjoined quests: the log says `joining N quests one by one · a few seconds apart`, the first join goes out at once, and the next one waits 2.5 to 6.5 seconds. The quest that ends first is joined first.
8. Press `claim all` with several ready quests: claims go out one at a time with the same gap. Press Stop while a join or claim is queued: nothing else goes out.
9. Open `Check my setup`: the last rows show `Enrolment block` and `Quest access`.

Pass: `tools/round436.test.js` passes. Run `npm run check`.

## Panel look pass (4.36.0)

1. Open the panel. The header shows the logo, the serif title, the version chip and the deadline chip. Start has a play mark; Stop has a stop mark when a run is live.
2. Look at the quest cards. Each card is a rounded box with a 1 px border. A live card has a teal rail and tint; a ready card has a gold rail and tint; a claimed card has a green rail and a muted name. The checkbox is a rounded square with a check mark. The status pill is round.
3. Hover a card: the border and background get a little brighter. Hover a button or a state tile: it lifts 1 px. Press it: it goes down.
4. Switch to Advanced. The Next up card has a quiet Show button. The four state tiles have a colour edge. The name box has a search mark. More stats has a chevron.
5. Press Focus on the Next up card. The card gets a short teal ring.
6. While quests load, the footer line has a pulsing teal dot. When the read fails, it has a red dot and stays clickable.
7. Switch dark -> light -> rgb. All three themes keep the same layout and contrast. Reduce motion stops the pulse, the ring and the hue.
8. Simple is the default: the header shows Start, Stop, Light, Advanced and Hide; the footer shows the count, next deadline, closing soon, pending/claimed and ready to claim. Press Advanced: the chart, queue, log, Copy, Info, the extra stats and the tool row appear. Reload: the choice is kept.
9. Check the widths: 320, 360, 380, 480 and 640 px do not overflow. The header stays under 100 px tall.

Pass: `node tools/panel-layout.test.js`, `node tools/panel-shot.js`, `node tools/panel-rgb-check.js` and `node tools/panel-renders.js` pass. Run `npm run check`.

## Suspension stop, game tail and accepted flag (4.35.0)

1. Start a run with a game quest. The log says `game started: <name>` and the footer lane line says `Game 1/1`. When the client has `QuestStore.isProgressingOnDesktop`, the line also says `1/1 accepted` or `0/1 accepted`; `Info` prints `diagnose: game <id> accepted: yes` or `no`.
2. Let the game quest complete. The log says `done · keeping the game open for Ns` (N is 48 to 120) and the stand-in stays in the game lane for that time. After the tail the log says `game closed` and the lane count drops.
3. Press Stop during the tail. The stand-in is removed at once.
4. Pause or untick a game quest. The stand-in is removed at once and no tail is logged.
5. Set `questAccessSuspendedUntil` in the future (or `isQuestAccessSuspended = true`) on the quest store while a run is live. The next pulse, video tick, activity beat or game pump stops the run and the log says `Discord suspended quest access ... · stopping`. No request goes out after that.

Pass: `tools/round435.test.js` passes. Run `npm run check`.

## Voice stream key, REST detection and paste budget room (4.34.0)

1. Join a Discord voice channel, then paste `discord-quest-completer.js` and press Start on an activity quest. The heartbeat must use `guild:<guild>:<channel>:<user>`; a DM call must use `call:<channel>:<user>`. With no call, the first DM is the fallback and then the first guild voice channel.
2. The REST module must be the one with `get`, `post`, `put`, `patch` and `del`. A module with only `get` and `post` is ignored.
3. A quest id with a quote, slash or space never enters the list.
4. The `prefs` snapshot has no account id.
5. `node tools/build.js --check` shows at least 25 free lines under the 1,300-line wall.

Pass: `tools/round434.test.js` passes. Run `npm run check`.

## Orb balance, notifications and claim history (4.33.0)

1. The footer shows `balance N orbs` from the client store or one read-only balance request; it reads `balance —` when the read fails, and a click reads it again.
2. Press `notify off` in Advanced: the browser asks once. A new ready quest, a quest that ends inside 24 hours and the all-done state each show one desktop notification. A missing or blocked permission stays silent and logs why.
3. Press `history`: the dialog lists claimed quests newest first. `copy history` copies plain text. `clear history` turns red after the first click and clears on the second click within five seconds.
4. Type a game name in the filter box: a quest with that app name stays visible.

Pass: `tools/round433.test.js` passes. Run `npm run check`.

## Auto-update (4.32.0)

1. Open the panel. It checks the latest GitHub release once. If a newer tag exists, the header shows `update vX.Y.Z`.
2. Press the update link. The popover shows up to three lines from the release notes and `download & verify`.
3. Press `download & verify`. The log shows `update vX.Y.Z downloaded · sha256 ok · N bytes` and `update copied to the clipboard · paste it in the console to apply`. Paste the clipboard in the console to run the new version.
4. If the release asset has no SHA-256 digest, the log says `update checksum missing · not applied` and nothing is copied.
5. If the file does not match the digest, the log says `update checksum mismatch · not applied · try the release page` and nothing is copied.
6. If the script version inside the file does not match the release tag, the log says `update version mismatch · not applied · try the release page` and nothing is copied.
7. Tampermonkey: install `discord-quest-completer.user.js`. The metadata has `@updateURL` and `@downloadURL` pointing at `releases/latest/download/discord-quest-completer.user.js`. Tampermonkey checks it and updates the script by itself when `@version` is higher.
8. Launcher: start `Discord-Quest-Completer-Launcher.exe` with an older build. It reads the latest release, downloads the launcher asset, checks the `sha256:` digest from the API, swaps the exe and starts the new one. If the new exe fails to start, the old exe comes back.
9. Offline: no update notice and no error popup. The panel keeps working.

`tools/round432.test.js` covers the digest checks, the version check, the fail-closed paths and the userscript metadata. `launcher/update_test.go` covers the launcher download, digest, swap and rollback with local test servers.

## Quest Log UI (4.31.0)

1. Open Discord and paste `discord-quest-completer.js`. The panel must show the Quest Log skin: dark ink, a teal Start button, gold Orbs and a serif title.
2. Scroll the middle of the panel. The chart, queue, quest list and log must move together. The header and footer must stay in place.
3. Press `advanced`. The footer must show the stats in two columns and the tool buttons in one row. Scroll that row sideways to reach `prefs`, `keys` and the other tools.
4. Press `light` and `rgb`. Text must stay readable in both themes. The rgb theme must move one hue across the title, accent and frame; with reduce motion on, the hue must stay still.
5. A quest ready to claim must show a gold rail, icon, pill and progress bar. A live quest must show a teal rail, a teal tint and a pulsing pill dot. A claimed quest must show green.
6. Press Start. The Start button must be disabled with a pulsing dot, and Stop must turn red.
7. Press `hide`. The `qc` chip must use the same colours as the panel in dark, light and rgb.
8. Press `prefs`. The dialog must cover the panel and the close button must be easy to hit. Press `keys` for the shortcut list.

`tools/ui-pass.test.js` covers the scroll area, footer layout, state classes, header labels, contrast and docs.

## Orbs Quest Home (4.30.4)

1. Open `https://discord.com/quest-home` while signed in. The page shows the Orbs banner and the `All Quests` / `Claimed Quests` tabs.
2. Paste `discord-quest-completer.js`. The panel must list the available quests again, not `0 quests`.
3. Open **Check my setup**; **Quest data** must say `N quests loaded` with N matching the cards on the page.
4. Each card must show its real state (ready, running, waiting or claimed), its progress and its Orbs reward from `rewards_config.orb_quantity`.
5. The footer `orbs open`, `orbs today` and the plan/CSV lines must add the same Orbs as the cards.
6. If the client returns snake_case payloads (`task_config_v2`, `quest_name`, `user_status`), the panel must still name the quest and read its task type, target and progress.

`tools/round431.test.js` covers the snake_case REST envelope, the store merge, the task and Orbs fields and the new DOM selectors.

# Verify this build

1. Open Discord and paste `discord-quest-completer.js` in the console.
2. Press **Check my setup** in the panel.
3. The screen must show your installed version, `Newer release`, `Discord account`, `Quest data`, `Panel storage`, `Ready Orbs`, `Best value`, `What is missing` and `Last error`. `Newer release` says `checking…` for a moment while the release request runs. If the request fails, it says `not checked`.
4. If `Discord account` says `not found`, open Discord while signed in and paste again.
5. If `Quest data` says `not loaded`, open the Quests page once and reopen the check. If it says `0 quests loaded`, the store is loaded and empty; that is not missing data.
6. `Newer release` is `yes` only when the latest tag is higher. `4.3.85` is newer than `4.3.84`; `4.3.85` is not newer than itself.
7. `Panel storage` must say `read and write`. If it says `blocked`, the browser blocks local storage; the goal, pauses and journal cannot be saved. Leave private mode or free some site storage, then reopen the check.
8. Press **Escape** in the setup screen. It closes and focus returns to **Check my setup**. Press Tab while it is open; focus stays on Close.
9. Check **Next up** at the top of the chart. It names one selected quest. The nearest deadline wins; with no dated quest, the highest progress wins. It shows progress, time left and Orbs. Press **Focus**; the quest list scrolls to that row and the row gets an accent rule. If no selected quest needs work, it says `All clear`.
10. Check the four status counts at the top. They are filter controls. Press **Ready**; the list shows only ready rewards and the line says `Showing ready · 1`. Press **All**; all quests return. Reload the panel and the last filter is back. Press **Focus** in **Next up** while a filter hides that quest; the filter returns to All and the row gets an accent rule.
11. Make the window 360 px wide. The panel must stay inside the window, with no horizontal scroll. The four filter controls sit in a 2x2 grid, each at least 44 px tall; the quest names wrap. The All control clears the filter.
12. Check **Deadline runway**. It lists the next four quests with `expiresAt`, oldest first. Each row shows the time left, the work left and `fits`, `late` or `manual`. The header counts those states. A completed quest is not listed. If no quest has a date, it says `No dated quest.`
13. Check the **Orbs** line under Quest mix. It shows the total and the four states, for example `Orbs 100 · 25 claimed · 10 ready · 15 running · 50 waiting`. The four numbers must add up to the total. A claimed quest counts under `claimed`, a completed or failed-claim quest under `ready`, a running quest under `running`, and every other quest under `waiting`. A reward that is not a number counts as zero.
14. Check **Orb goal** under the Orbs line. With no saved value it reads `Orb goal 1000 · 25 / 1000 · 3%`, where 25 is the claimed Orbs. Click it once; it reads 2000 and the percent halves. Keep clicking to reach 5000, 10000, `off` and 500. Reload the page and paste again; the last goal must be back. Press Tab to the control and press Enter; it changes the goal the same way.
15. The goal counts claimed Orbs only. A ready or running reward moves the total in the Orbs line, not the goal bar.

The check reads saved data and makes one read-only GitHub request. It does not start a quest.

The one step that needs your account: open the Quests page while signed in, so `Quest data` changes from `not loaded` to a count. If it stays empty, copy the `Last error` line and report it.

## What this build tested

- `npm run check`: the English gate, the build and artifact check, the unit suite, the console smoke modes, the panel layout at 320, 360, 380, 480 and 640 px, and the coverage floors.
- The state filter test: the four filter counts, the saved value, the empty view, the Focus reset and the 2x2 filter grid at 360 px.
- The focus test: the next quest, its progress and Orbs, the Focus jump and the `All clear` state. The empty and read-error states are checked too.
- The setup check test: the storage row reads `blocked` without storage and `read and write` with it, and the running release check reads `checking…`.
- The panel test renders the real `mount()`, `tally()` and `render()` against the stub DOM; the screenshots use the same HTML.
- The 360 px layout was checked in Chromium with the harness, not in the Discord client. The launcher was not run on Windows in this round. SmartScreen was not checked.
- No real Discord account, quest store, claim or rate limit was used. A changed client payload is not proven by this build.

## Ready Orbs (4.3.83)

1. Open the panel on the Quests page.
2. The filter row shows `N Orbs ready` for the quests that are ready to claim.
   The number is a word, not colour alone. A zero state says `0 Orbs ready`.
3. Press the strip. The list switches to the Ready filter and the line says
   `Showing ready · N`.
4. Press **Ready** with no ready quest. The empty view has one **Show all**
   button. Press it; the list returns to every quest.
5. Open **Check my setup**. The **Ready Orbs** row shows the same count as the
   strip and never includes a token.
6. Set the window to 320, 360, 380, 480 and 640 px. The strip and the All button
   stay on one line, and the page has no horizontal scroll.

The checks `tools/panel-filter.test.js`, `tools/doctor.test.js` and
`tools/panel-layout.test.js` cover these steps. They use the real mount(),
render() and doctorRows(), not a copy of the panel.

## Top reward (4.3.84)

1. Open the panel on the Quests page.
2. The Orbs line ends with `· top N Orbs` when at least one quest has a reward. The number is the highest single reward, not the sum.
3. Hover the line. The tooltip names the quest that owns that reward.
4. A quest with no numeric reward does not become the top reward; a zero reward hides the suffix.
5. Open **Check my setup**. The **Ready Orbs** row ends with `· top N` and uses the same number.
6. Set the window to 360 px. The Orbs line wraps inside the panel, the four filter controls stay in a 2x2 grid, and the page has no horizontal scroll.

`tools/orb-tally.test.js` checks the text and the tooltip. `tools/doctor.test.js` checks the row. `tools/panel-shot.js` saves `docs/screenshots/panel-360x800.png` and fails on horizontal scroll or an overlap between the chart, the list and the footer.


## Sort by value (4.3.85)

1. Open the panel on the Quests page. The filter row has **By progress**.
2. Press it once. It reads **By value**, and each card ends with its rate, for
   example `· 2.5 Orbs/min`. A quest that is claimed or complete has no rate.
3. Reload the page and paste again. The control is still **By value** and the
   list keeps that order.
4. Press it again. It reads **By progress**, the rates leave the cards and the
   nearest work returns to the top.
5. Open **Check my setup**. The **Best value** row shows the same rate and the
   quest name, or `none` when no selected quest still needs work.
6. Set the window to 360 px. The filter row wraps without horizontal scroll and
   the four counts stay in a 2x2 grid.
7. A quest with a count target, such as a voice activity, has no rate and no
   `s` suffix: the card reads `0 / 1 · 20 Orbs`. It sorts as no rate.

`tools/sort-value.test.js` checks the order, the rate text, the saved choice
and the doctor row against the real `mount()` and `render()`.

## Auto next (4.3.88)

1. With every quest done and claimed, press Start. The run stays on; the footer says `waiting for quests` and the log says `every quest is done · waiting for the next ones`.
2. Wait for a new quest to appear or reload the page. Within one minute the pulse adopts it, the log says `new quests arrived · driving again`, and the run drives it without a second paste.
3. Stop still ends the wait. The next Start works as before.
4. `node tools/smoke.js --waiting-next` proves the same path against the fake client.

## Claim all, hidden, ready alert and copy summary (4.3.93)

1. Open the panel with a completed, unclaimed quest visible while running. The filter row shows `claim all (1)`.
2. Press it once: it reads `confirm claim all (1)` and sends nothing. Press again: it reads `claiming…`, sends one claim request per ready quest with the sealed blob, and the log says `claimed X of N`.
3. Press `hide` on a card. It leaves the list, the queue and the time left; `hidden (1)` and `1 hidden · show` appear, and the header total stays on the full list. `hidden (1)` opens the hidden filter, `show` on the card or `1 hidden · show` brings it back, and reload keeps the set for that account.
4. Press `alert off` so it reads `alert on` with the tab title of your choice: the title becomes `(N ready) <title>`. Start arms the audio context; a new ready quest beeps once and bumps the count. Press `alert on` to go back to off: title restored, no beep.
5. Press `copy summary`. The clipboard holds five short lines: heading, ready Orbs, next deadline, state counts and top quest. The log says `Summary copied to the clipboard`.
6. `node tools/claim-all.test.js`, `node tools/hide-quest.test.js` and `node tools/alert-summary.test.js` drive the real `mount()`, `render()` and `tally()`. `npm run check` and `npm run test:panel` are green.



## Per-account preferences and pace (4.3.94)

1. Open the panel on the Quests page, press **Ready** and press **By progress** once so it reads **By value**. Click the Orb goal once so it reads 2000. Press the footer lane control once so the game limit is 2. Press `pace normal` once so it reads `pace slow`.
2. Switch the client to another Discord account and paste the script again. The filter, the sort mode, the goal, the lane limit and the pace are that account's own values: the old device-wide filter and sort are adopted once, and the other fields start at their defaults.
3. Switch back. The first account shows **Ready**, **By value**, 2000, game limit 2 and `pace slow`.
4. Press `pace slow`; it reads `pace quick` and the label names the 5 to 7 s gap. Press it again for `pace normal` and 7 to 9.5 s.
5. Pause a quest on one account, then switch accounts. The other account shows no PAUSED pill; switching back restores it.

`tools/account-prefs.test.js` and `tools/pace.test.js` drive the real `mount()`, `render()` and `tally()` against the stub DOM.

## Type filter and select all (4.3.95)

1. Open the panel. Beside the quest name box there is a `type all` button and a `select all (N)` button.
2. Press `type all`. The button reads `type video`, the list keeps only video quests, and the filter line reads `Showing all · video · 3 of 5`.
3. Keep pressing: `type game`, then `type other`, then `type all`. The list returns to every quest; the counts on the four status tiles never change.
4. Press `type video` and then the **Ready** filter. Only ready video quests stay, the line reads `Showing ready · video · 1 of 1`, and typing in the name box narrows that same list.
5. Pick a type with no matching quest. The empty view names the type and offers **Show all types**; pressing it clears only the type filter and leaves the state filter as it was.
6. Reload the panel. The saved type returns for that account; another account starts from `all`.
7. Press `select all (N)`. Every visible quest the script can drive is ticked, the button reads `clear (N)`, and the log says `selected N quests`.
8. Press it again. Those quests are unticked, the log says `cleared N quests`, and the opt-out set is saved for that account.
9. Apply a state filter or a type filter. The number in parentheses counts only the visible quests the script can drive; a view with nothing selectable hides the button.
10. Narrow the window to 320 px. The name box and both buttons wrap inside the panel with no horizontal scroll.

The checks `tools/type-filter.test.js` and `tools/select-all.test.js` cover these steps against the real mount(), render() and tally(); the screenshots in `docs/screenshots` are regenerated by `npm run test:panel`.


## Quest details and keyboard shortcuts (4.6.0)

1. Open the panel with quests loaded. Each card has a `details` control after `hide`.
2. Press `details` on a video quest. A flat line opens under the card with the task type and target, app name, Orbs reward, exact expiry time and enrolled date; the control reads `less` and its `aria-expanded` is `true`. Press `less` to close it.
3. Open a claimed quest: the detail line ends with `claimed <date>`. Open a quest with no expiry or enrollment: it says `no end date` and `not started` instead of a zero or a guess.
4. Reload or re-paste: the same quest stays open for that account; another account starts with no details open.
5. Press the footer `keys` control (or `?` with focus inside the panel): the one-row shortcut list opens; press `?` or Escape to close it.
6. With focus inside the panel: `/` puts the cursor in the name box; `a` selects every visible drivable quest and `a` again clears them; `p` pauses/resumes all selected quests; `d` cycles `density roomy`/`compact`; `t` cycles dark → light → rgb; `r` clears the state, name, type, reward, Orbs floor, auto and fit filters in one press.
7. Type `a` in the name box: no shortcut fires. Ctrl/Cmd combinations are left to the browser.

`tools/details-keys.test.js` drives the real `mount()`, `cardFor()`, `render()` and `toggleDetails()` against the stub DOM; `npm run test:panel` renders the new controls at 320 to 1440 px.

## Copy CSV and panel prefs (4.7.0)

1. In the footer press `copy csv`. The clipboard holds one header row (`name,state,percent,orbs,task,target,expires`) and one row per visible quest; hidden quests and active filters narrow the rows, and the log reads `CSV copied to the clipboard: N visible quests`.
2. Press `prefs`. The `panel prefs` dialog opens with a JSON snapshot that includes the effective defaults even before anything is saved (`dqc-sort`, `dqc-orb-goal`, `dqc-density`, `dqc-pace`, `dqc-game-limit`, `dqc-theme`, `dqc-alert` and the rest). `copy json` copies it and the log names the field count.
3. Change a setting, paste a saved snapshot into the box and press `import`. Known keys apply to the current account, unknown keys are ignored, and the log reads `Prefs imported: N fields`. Bad JSON or a wrong schema logs a short error and changes nothing.
4. `close` hides the dialog and returns `aria-expanded` to false. No network calls are made and pacing is unchanged.

## Session time budget (4.8.0-4.9.0)

1. In the footer press `budget`: it cycles `off`, `15m`, `30m`, `1h`, `2h`, `4h`, saved per account under `dqc-budget` and carried in the `prefs` export/import snapshot. Click, Enter and Space all advance it.
2. Open the Time budget card. With a budget active, press Enter on the card: the visible supported quests that fit are selected and the unsupported ones that do not fit are cleared. The choice is saved per account under `dqc-budget-apply`, and the log names how many were selected.

Pass: `tools/budget-plan.test.js` covers the cycle ladder, the saved fallback, the fit/over/late totals, the untimed work and the Enter apply. Run `npm run check`.

## Copy today (4.10.0)

1. In the footer press `copy today` (click, Enter or Space) or the `copy this plan` link on the Time budget card: the clipboard holds the plan in the card order (nearest deadline first), `[fit]` or `[over]` plus the work time on every quest, the fit/over/late totals, and a plain line when no budget is set.

Pass: `tools/copy-day.test.js` covers the no-budget text, the plan order, the keyboard Enter and the 30m fit/over marks. Run `npm run check`.

## Next deadline (4.11.0)

1. With at least one dated active quest, the footer reads `next: <quest name> in <time>` right after `copy today`.
2. With no dated active quest it reads `next: none`.

Pass: `tools/next-deadline.test.js` covers the soonest dated quest and the empty case. Run `npm run check`.

## Quest detection in three layers (4.12.0-4.12.1)

1. Paste the script on the Quests page: quests are found by the Discord quest store shape (`getQuest`, `getQuests`), then by the quest cards in the page DOM, then by `/api/v9/quests/@me`. A quest that misses a field is skipped, not fatal.
2. Narrow the panel below 380 px: all seven header buttons stay on one row and the header stays under 100 px.

Pass: `tools/quest-detect.test.js` and `tools/mode-update.test.js` cover the three layers and the merge; `tools/panel-layout.test.js` checks 320, 360, 380, 480 and 640 px. Run `npm run check`.

## Closing soon, pending vs claimed, total time left (4.13.0-4.15.0)

1. Under the daily counter the line reads `closing soon: N end in <time>` naming the first quest, or `closing soon: none`; it turns amber under one hour.
2. The footer shows `N pending - M claimed` from `userStatus.claimedAt`, visible in Simple mode.
3. The `time left <time> - N quests` line sums the remaining time of active quests; completed, expired and undated quests stay out; with no active quest it reads `time left -`.

Pass: `tools/closing-soon.test.js`, `tools/quest-split.test.js` and `tools/quest-timeleft.test.js` pass. Run `npm run check`.

## Expiring alert (4.16.0)

1. A quest that ends inside 24 hours logs one notice `<name> ends in 6h 10m`, once per quest, and the header deadline turns amber.

Pass: `tools/round416.test.js` covers the once-per-quest notice and the amber header. Run `npm run check`.

## Queue lineup and ready to claim (4.17.0-4.18.0)

1. The footer shows `queue N - video a - play b` (the three biggest task types first, `queue empty` when none) with `data-helpline`.
2. The footer shows `ready to claim: 2 - 150 orbs` with `data-ready`, or `ready to claim: none` when nothing waits. Both lines stay visible in Simple mode.

Pass: `tools/round417.test.js` and `tools/round418.test.js` pass. Run `npm run check`.

## Real quest detection on the Quests page (4.19.0-4.20.0)

1. Open https://discord.com/quest-home and paste the script: `loadQuests()` awaits the real `GET /quests/@me` (api module, then same-origin fetch) before deciding, merges it over the store and page cards, and the panel no longer reads `0 pending` while quests wait.
2. A real envelope `{ quests, excluded_quests, quest_enrollment_blocked_until }` (plus `blocked_quests` when present) is parsed; error bodies and non-object JSON are rejected. Each quest's top-level `user_status` is read alongside `userStatus` and `quest_user_status`.

Pass: `tools/round419.test.js` and `tools/round420.test.js` pass. Run `npm run check`.

## Hide done filter (4.21.0)

1. Press `hide done`: claimed quests drop from the visible list, the plan text and the CSV while every count stays on the full list.
2. The button turns `show done`; an empty view names the filter and offers `Show done`; `r`/reset clears it with the other filters.

Pass: `tools/round421.test.js` covers the filter, the CSV and the reset. Run `npm run check`.

## Quest read retry button (4.22.0)

1. When the quest read fails, the footer `could not read quests - retry` line takes `role="button"`, `tabindex="0"` and an amber colour.
2. Click it, or press Enter or Space: it shows `loading quests.`, reads `/quests/@me` again, records the new read state and retries.

Pass: `tools/round422.test.js` covers the keyboard path and the re-read. Run `npm run check`.

## Auto start on the quest page (4.23.0)

1. Paste the panel on `/quest-home` (or `/quests...`): it waits for the client modules and starts the run by itself without a Start click, logging `quest page open - starting automatically`.
2. If the client is not ready, it retries up to 20 times (1.5 s apart) and then logs `quest page open but the client is not ready - press Start`.

Pass: `tools/round423.test.js` covers the retry cap and the fallback line. Run `npm run check`.

## Session summary and copy debug (4.25.0-4.26.0)

1. Start stamps the run clock; Stop logs `session - 2 claimed - 15 Orbs - 4m` when the run claimed or failed something. Claims and Orbs come from the local claim history inside the window, failed claims from the journal; a run that did nothing logs no summary line.
2. In the footer press `copy debug` (click or Enter): the clipboard holds version, page, mode, theme, density, pace, run state, quest counts by lane, lanes in use, read state, journal counts and the last 20 log lines. No private fields.

Pass: `tools/round425.test.js` and `tools/round426.test.js` pass. Run `npm run check`.

## Orbs today, update notice, claim streak, orbs open (4.27.0-4.30.3)

1. The footer shows `today 2 quests - 1,500 orbs` or `today: 0 orbs` from the local claim history only.
2. The update notice shows only for a newer tag; a download applies only when its SHA-256 matches `SHA256SUMS.txt` (missing row or mismatched sum refuses and logs the reason).
3. The footer shows `streak N days` for local claimed days in a row (today or yesterday starts it), `no claim streak` when empty or stale.
4. The footer shows `orbs open: N` for the rewards of unclaimed quests (`data-orbsleft`), visible in Simple and Advanced.

Pass: `tools/round427.test.js` through `tools/round430.test.js` pass. Run `npm run check`.

## Discord Orbs Quest Home (4.30.4)

1. Open https://discord.com/quest-home and paste the script. The panel lists the quests with their real name, task, progress, state and Orbs instead of `0 quests`.
2. The REST envelope is snake_case (`task_config_v2`, `rewards_config`, `orb_quantity`, `messages.quest_name`, `user_status`); the reader accepts it next to camelCase, and the DOM layer reads the new `quests_<id>` cards next to the `/quests/<id>` links.
3. A quest with only `orb_quantity` shows its Orbs; a quest with only `rewards_config` shows its reward; a mixed payload shows neither twice.

Pass: `tools/round431.test.js` covers the snake_case envelope, the store merge, the Orbs and task fields and the new DOM selectors. Run `npm run check`.
