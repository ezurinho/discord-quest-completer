# Round 90 — repo agent time decay and check test sync

Date: 2026-12-30

## Sources

Web search was not available this round: the shared daily quota was already
used until 2026-12-31 00:00 UTC. The design comes from the shared repo agent
spec (2026-12-29, "Every round after the first") and the repo's own checks.

- Shared repo agent spec: improve the agent every round with real actions or
  checks, sharper rules and better learning.
- Repo checks: `tools/check.js`, `tools/check-english.js`,
  `tools/english-comments.test.js`, `tools/readme.test.js`,
  `tools/build.js --check`, `tools/build-userscript.js --check`,
  `tools/panel-map.test.js`, `tools/panel-remount.test.js`, `SHA256SUMS.txt`,
  version pins in `package.json`, `src/`, `README.md`, `docs/VERIFY.md` and
  `tools/round*.test.js`, plus every `tools/*.test.js` file in `npm run check`.
- Prior round: `docs/ROUND89.md` and `tools/round459.test.js`.

## What changed

- **Time-aware recency**: `agentRecentRate` keeps the positional weights
  (1, 1/2, 1/4, ...) and adds a time half-life of 7 days measured in whole
  days from the newest outcome of that kind. Rows from the same day keep the
  positional weights; a row a week older counts half and two weeks older
  counts a quarter. A stale win or loss fades toward the all-time rate.
  Invalid or missing timestamps keep the old positional weights, so old memory
  keeps its score.
- **Adaptive block cooldown**: the block cooldown starts at 6 hours on the
  second failure and doubles for each extra failure, capped at 24 hours
  (multiplier 4). A success clears the block and resets the streak, so the
  next block starts at 6 hours again.
- **New check and action**: `check_tests` checks that every `tools/*.test.js`
  file has a `node tools/<file>` step in `package.json` `check`.
  `sync_check_tests` appends the missing steps in sorted order, supports
  `dryRun`, and is idempotent. On this repo it wired `copy-day.test.js`,
  `next-deadline.test.js` and `panel-dom.test.js` into `npm run check`.
- **Observation**: `check_tests` joins the timed checks and reports its own
  `ms`.
- **Learning**: `score_rate` still blends the all-time Laplace rate, the
  recency-weighted rate and the kind plus context rate with prior weight 4;
  the recency rate now uses the time decay above.
- **Tests**: `tools/round460.test.js` covers time decay, adaptive cooldown,
  `check_tests`, `sync_check_tests`, the real cycle, the CLI and the real
  repo run. Round 427–459 version pins, docs fixtures and check counts are
  updated for the new check.
