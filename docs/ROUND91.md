# Round 91 — repo agent explore bonus and duplicate check cleanup

Date: 2026-12-30

## Sources

Web search was not available this round: the shared daily quota is used until
2026-12-31 00:00 UTC. The design comes from the shared repo agent spec
(2026-12-29, "Every round after the first") and the repo's own checks.

- Shared repo agent spec: improve the agent every round with real actions or
  checks, sharper rules and better learning.
- Repo checks: `tools/check.js`, `tools/check-english.js`,
  `tools/english-comments.test.js`, `tools/readme.test.js`,
  `tools/build.js --check`, `tools/build-userscript.js --check`,
  `tools/panel-map.test.js`, `tools/panel-remount.test.js`, `SHA256SUMS.txt`,
  version pins in `package.json`, `src/`, `README.md`, `docs/VERIFY.md` and
  `tools/round*.test.js`, every `tools/*.test.js` file in `npm run check`, and
  duplicate steps in `npm run check`.
- Prior round: `docs/ROUND90.md` and `tools/round460.test.js`.

## What changed

- **Explore bonus**: `agentExploreBonus` gives an untried action kind a
  `0.02` bonus on its score when memory already has tries for other kinds.
  Tried kinds keep the plain `base * (0.25 + 0.75 * score_rate)` score, and a
  fresh memory (no tries yet) scores the same as before. The bonus is exported
  for tests and status tools. `score_rate` itself is unchanged: all-time
  Laplace rate, recency-weighted rate with the 7 day time half-life, and the
  kind plus context rate, blended with prior weight 4.
- **New check `check_dupes`**: checks that `package.json` `check` has no
  duplicate steps. It handles a missing or invalid package, a missing check
  script and an empty check script, reports its own `ms`, and lists duplicate
  steps in sorted order.
- **New action `dedupe_check_script`**: removes duplicate steps from
  `package.json` `check` while keeping the first occurrence, supports
  `dryRun`, returns an honest browser message and is idempotent.
- **Observation**: `check_dupes` joins the timed checks, so observation now
  runs 12 checks. `check_tests` and `check_dupes` both read the package scripts
  and report their own `ms`.
- **Tests**: `tools/round461.test.js` covers the explore bonus, the new check
  and action, the real cycle on a copy and the real repo run. Version pins in
  round 427–460 and docs fixtures are updated for the new check.
