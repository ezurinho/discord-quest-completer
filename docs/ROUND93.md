# Round 93 — repo agent lock metadata and context streak penalty

Date: 2026-12-31

## Sources

- npm Docs, `package-lock.json` (2025-10-04): top-level `name` and `version`
  match `package.json`, and the root project entry under `packages[""]`
  carries the project name and version.
  https://docs.npmjs.com/cli/v12/configuring-npm/package-lock-json/
- fileformats.org, npm lockfile format: `lockfileVersion` 3 uses the
  `packages` map, and the empty key `""` is the root project.
  https://fileformats.org/code/build/package-lock/
- Shared repo agent spec (2026-12-29, "Every round after the first"): improve
  the agent every round with real actions or checks, sharper rules and better
  learning.
- Repo checks: `tools/check.js`, `tools/check-english.js`,
  `tools/english-comments.test.js`, `tools/readme.test.js`,
  `tools/build.js --check`, `tools/build-userscript.js --check`,
  `tools/panel-map.test.js`, `SHA256SUMS.txt`, version pins in `package.json`,
  `src/`, `README.md`, `docs/VERIFY.md` and `tools/round*.test.js`, every
  `tools/*.test.js` file in `npm run check`, and the 4.62.0 rules
  (`score_rate`, `check_tests`, `check_dupes`, `dedupe_check_script`,
  `workflow_pins`, `pin_workflow_actions`).
- Prior round: `docs/ROUND92.md` and `tools/round462.test.js`.

## What changed

- **New check `lock_meta`**: reads `package.json` and `package-lock.json` and
  checks the lock top-level `name` and `version` plus the root package entry
  `packages[""].name` and `packages[""].version` match `package.json`. It
  handles a missing or invalid package, a missing name or version, a missing
  or invalid lock, and a missing `packages[""]` entry. A mismatch reports
  `mismatch: name (...), version (...), packages name (...), packages version
  (...)`. The check reports its own `ms`, and observation now runs 14 checks.
- **New action `sync_lock_meta`**: copies `name` and `version` from
  `package.json` into the lock top-level fields and the root package entry,
  keeps the rest of `package-lock.json` intact, supports `dryRun`, returns
  honest messages for missing or invalid files, is idempotent, and returns the
  browser message in the panel.
- **Context streak penalty**: `agentStreakFactor(memory, kind, context)` now
  also counts the trailing run of failures for that exact kind and context in
  memory history. The score uses the larger of the kind failure streak and the
  context failure run, so a context that keeps failing ranks lower even after
  another context succeeds or a block cooldown ends. A kind or context with a
  streak of 0 or 1 keeps the plain score; a streak of 2 or more uses
  `1 / (1 + 0.25 * (streak - 1))`.
- **Docs check**: `agentCheckDocs` now expects `docs/ROUND93.md` and
  `Round 93`. The 4.62.0 rules (`score_rate`, `check_tests`, `check_dupes`,
  `dedupe_check_script`, `workflow_pins`, `pin_workflow_actions`) stay the
  same.
- **Tests**: `tools/round463.test.js` covers the new check, the new action,
  the context streak factor, the real cycle on a copy and the real repo run.
  Version pins in round 427–462 and docs fixtures are updated for the new
  check.

## Commands

```bash
node tools/round463.test.js
node tools/agent-cli.mjs run --dry-run
node tools/agent-cli.mjs run
node tools/agent-cli.mjs status
```
