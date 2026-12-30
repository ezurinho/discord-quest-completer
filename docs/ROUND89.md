# Round 89 — repo agent learning pass

Date: 2026-12-29

## Sources

No web fetch this round: the web quota is exhausted until 2026-12-30 00:00 UTC.
The design comes from the shared repo agent spec (2026-12-29, "Every round
after the first") and the repo's own checks.

- Shared repo agent spec: improve the agent every round with real actions or
  checks, sharper rules and better learning.
- Repo checks: `tools/check.js`, `tools/check-english.js`,
  `tools/english-comments.test.js`, `tools/readme.test.js`,
  `tools/build.js --check`, `tools/build-userscript.js --check`,
  `tools/panel-map.test.js`, `tools/panel-remount.test.js`, `SHA256SUMS.txt`,
  version pins in `package.json`, `src/`, `README.md`, `docs/VERIFY.md` and
  `tools/round*.test.js`, plus `package.json` round test scripts.
- Prior round: `docs/ROUND88.md` and `tools/round458.test.js`.

## What changed

- **Scoring**: `score_rate` blends the all-time Laplace rate for the kind
  (prior 0.5), a recency-weighted rate over the last 8 outcomes of that kind
  (weights 1, 1/2, 1/4, ...) and the Laplace rate for the exact kind and
  context. Each blend uses a prior weight of 4. A fresh memory scores exactly
  like the old Laplace rate.
- **Failure streak**: `stats[kind].streak` counts consecutive failures for the
  kind and resets to 0 on a win. `status` shows `rate`, `confidence`
  (`tries / (tries + 4)`) and `streak` for each kind.
- **Block cooldown**: blocked entries carry `until` (6 hours by default). The
  cycle skips a block while the cooldown runs, tries the action again after it,
  moves `until` forward on a new failure and clears the block on a win. Old
  memory without `until` stays blocked until a success.
- **Explore**: when the top candidate is blocked, the cycle picks the next open
  candidate and sets `explored: true`.
- **New check and action**: `round_scripts` checks the newest round test has a
  `test:roundNNN` script and runs in `npm run check`; `sync_test_script` fixes
  `package.json` safely and is idempotent.
- **Observation**: each check reports `ms` and the observation reports
  `duration_ms`. When `tools/check.js` passes, its own build check replaces
  the separate `tools/build.js --check` spawn.
- **Tests**: `tools/round459.test.js` covers the new learning, cooldown,
  exploration, check and action, the real cycle, the CLI, the panel line and
  the real repo run.
