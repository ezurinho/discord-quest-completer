# Round 92 — repo agent workflow pins and streak penalty

Date: 2026-12-30

## Sources

Web search was not available this round: the shared daily quota is used until
2026-12-31 00:00 UTC. The design comes from the shared repo agent spec
(2026-12-29, "Every round after the first"), the repo's own workflow pin
checks and the repo's own agent tests.

- Shared repo agent spec: improve the agent every round with real actions or
  checks, sharper rules and better learning.
- Repo workflow policy: `.github/workflows/*.yml` pins every action to a
  full commit SHA with a version label comment, and `tools/check_action_pins.py`
  guards that policy in CI.
- Repo checks: `tools/check.js`, `tools/check-english.js`,
  `tools/english-comments.test.js`, `tools/readme.test.js`,
  `tools/build.js --check`, `tools/build-userscript.js --check`,
  `tools/panel-map.test.js`, `SHA256SUMS.txt`, version pins in `package.json`,
  `src/`, `README.md`, `docs/VERIFY.md` and `tools/round*.test.js`, every
  `tools/*.test.js` file in `npm run check`, and the checks from 4.61.0
  (`score_rate`, `check_tests`, `check_dupes`, `dedupe_check_script`).
- Prior round: `docs/ROUND91.md` and `tools/round461.test.js`.

## What changed

- **New check `workflow_pins`**: scans `.github/workflows/*.yml` and `.yaml`
  and checks that every `uses:` action is pinned to a 40-character commit SHA
  with a version label comment (`# v...`). Local `./` actions and
  `docker://` refs are skipped. A tag ref reports `unpinned`, and a pinned
  SHA with no label reports `missing label`. The check reports its own `ms`,
  and observation now runs 13 checks.
- **New action `pin_workflow_actions`**: builds a local map from the pinned
  actions already in the workflow files. A tag ref like
  `actions/checkout@v7.0.1` is replaced with the known pinned SHA and label
  when another workflow pins the same action and tag. A pinned SHA with no
  label gets the label from a known pin with the same SHA. The action supports
  `dryRun`, is idempotent, returns `manual pin needed` honestly when no local
  pin exists, and returns the browser message in the panel.
- **Streak penalty**: `agentStreakFactor(memory, kind)` returns `1` for a kind
  with a failure streak of 0 or 1, and `1 / (1 + 0.25 * (streak - 1))` for a
  kind with 2 or more failures in a row. The candidate score now multiplies
  `base * (0.25 + 0.75 * score_rate)` plus the exploration bonus by that
  factor. A fresh memory, a tried kind with a clean streak and a kind with one
  failure keep the exact old score. After a block cooldown ends, a recovering
  kind ranks below healthy open actions. `streakFactor` is exported for tests
  and tools.
- **Docs check**: `agentCheckDocs` now expects `docs/ROUND92.md` and
  `Round 92`. The 4.61.0 rules (`score_rate`, `check_tests`, `check_dupes`,
  `dedupe_check_script`) stay the same.
- **Tests**: `tools/round462.test.js` covers the new check, the new action,
  the streak factor, the real cycle on a copy and the real repo run. Version
  pins in round 427–461 and docs fixtures are updated for the new check.

## Commands

```bash
node tools/round462.test.js
node tools/agent-cli.mjs run --dry-run
node tools/agent-cli.mjs run
node tools/agent-cli.mjs status
```
