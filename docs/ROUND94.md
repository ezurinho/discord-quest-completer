# Round 94 — repo agent lock dependencies and streak decay

## What changed

- New check `lock_deps` compares `package.json` `dependencies` and `devDependencies` with the root package entry (`packages[""]`) in `package-lock.json`. The lock root dependency maps are part of the npm lockfile format and must match the package manifest. The check reports `mismatch: dependencies (...), devDependencies (...)` with the sorted names that are missing, extra or have a different range. Invalid package dependency maps report `package.json dependencies are invalid`, and missing or invalid files report the same clear messages as `lock_meta`.
- New action `sync_lock_deps` copies the dependency maps from `package.json` into the lock root entry. It sorts keys for a stable write, removes a root field when the package map is empty, keeps the rest of `package-lock.json` intact, supports `dryRun`, returns honest missing, invalid and browser messages, and is idempotent.
- Observation now runs 15 checks. `lock_deps` is timed with its own `ms` and joins the observation after `lock_meta`.
- Learning sharpening: `agentStreakFactor(memory, kind, context, now)` now applies streak decay. The kind failure streak and the trailing context failure run are each converted to an effective streak by fading the excess over 1 with the same 7 day half-life used by `score_rate`: `1 + (streak - 1) * 0.5 ^ (age_days / 7)`. The score uses the larger effective streak, so a fresh streak keeps the exact old factor, while a two-failure streak 7 days old fades from `0.8` to `8/9` and a three-failure streak 7 days old fades to `0.8`. Invalid timestamps keep the full old penalty so existing memories and tests stay stable. `decide` passes `obs.timestamp`; without a timestamp it falls back to the newest valid history row.
- `score_rate` keeps the same all-time, recency-weighted and context blend with a prior weight of 4. The new decay only affects the streak multiplier, so a fresh memory and a clean streak keep the exact old score.

Existing checks and scoring stay active: `score_rate` still blends the all-time, recency-weighted and context rates; `check_tests`, `check_dupes`, `dedupe_check_script`, `workflow_pins`, `lock_meta` and `sync_lock_meta` keep working beside the new check and action.

## Checks and actions

- `lock_deps` details: `package-lock dependencies match package.json`, `mismatch: dependencies (alpha), devDependencies (beta, gamma)`, `package.json dependencies are invalid`, `package.json is missing`, `package.json is not valid JSON`, `package-lock.json is missing`, `package-lock.json is not valid JSON`, `package-lock.json packages are missing`.
- `sync_lock_deps` details: `would sync package-lock dependencies: ...`, `synced package-lock dependencies: ...`, `package-lock dependencies match package.json`, plus the same honest missing and invalid errors.
- Candidate: kind `sync_lock_deps`, context `package-lock.json`, title `sync package-lock dependencies`, base `0.64`, reason `lock_deps failed: ...`.

## Tests

`tools/round464.test.js` covers the version and docs pins, the 25 free line budget, old round pins, built needles, fresh and aged streak factors for kind and context runs, the decision timestamp path, all `lock_deps` details and `sync_lock_deps` dry run, idempotence, missing, invalid and empty dependency maps, the browser message, a fake cycle, the real repo observation with 15 checks and a real cycle on a copy that corrupts only the lock root dependency range and restores it byte for byte.

Run `npm run test:round464`, `npm run test:round463`, `npm run test:round462` and `npm run check`.

## Sources

- npm lockfile docs: `packages[""]` root entry mirrors the package manifest dependency maps.
- npm package.json docs: `dependencies` and `devDependencies` maps.
- fileformats.org npm lockfile format notes for lockfile version 3.
